package io.github.abolfazlrwm.banksms

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** Same reduction as python/tests/conftest.py::flatten (see spec/SPEC.md). */
internal fun flatten(result: ParsedSms?): JsonElement {
    if (result == null) return JsonNull
    fun ref(value: AccountRef?) = value?.let { JsonPrimitive("${it.kind.wire}:${it.last4}") } ?: JsonNull
    fun pad(value: Int) = value.toString().padStart(2, '0')
    val date = result.date?.let { d ->
        val parts = mutableListOf<String>()
        if (d.month != null && d.day != null) parts += "${d.year ?: "?"}-${pad(d.month)}-${pad(d.day)}"
        if (d.hour != null && d.minute != null) {
            parts += "${pad(d.hour)}:${pad(d.minute)}" + (d.second?.let { ":${pad(it)}" } ?: "")
        }
        parts.joinToString(" ").ifEmpty { null }
    }
    return JsonObject(
        mapOf(
            "kind" to JsonPrimitive(result.kind.wire),
            "bank" to JsonPrimitive(result.bank),
            "senderVerified" to JsonPrimitive(result.senderVerified),
            "direction" to JsonPrimitive(result.direction?.wire),
            "amount" to JsonPrimitive(result.amount),
            "balance" to JsonPrimitive(result.balance),
            "fee" to JsonPrimitive(result.fee),
            "unit" to JsonPrimitive(result.unit.wire),
            "channel" to JsonPrimitive(result.channel.wire),
            "account" to ref(result.account),
            "counterparty" to ref(result.counterparty),
            "date" to JsonPrimitive(date),
        ) + listOfNotNull(
            result.merchant?.let { "merchant" to JsonPrimitive(it) },
            result.terminalId?.let { "terminalId" to JsonPrimitive(it) },
        ).toMap(),
    )
}

/** JSON numbers parse back as e.g. 250000000 vs 2.5E8 depending on source; compare by content. */
private fun canonical(element: JsonElement): JsonElement = when (element) {
    is JsonObject -> JsonObject(element.mapValues { canonical(it.value) })
    is JsonPrimitive -> if (!element.isString && element.content.toLongOrNull() != null) {
        JsonPrimitive(element.content.toLong())
    } else {
        element
    }
    else -> element
}

class CorpusTest {
    private val cases: List<JsonObject> = File("../spec/corpus").listFiles { f -> f.name.endsWith(".json") }!!
        .sortedBy { it.name }
        .flatMap { file -> Json.parseToJsonElement(file.readText()).jsonObject["cases"]!!.jsonArray.map { it.jsonObject } }

    @Test
    fun corpusIsNotEmpty() {
        assertTrue(cases.size >= 50)
    }

    @Test
    fun everyCorpusCaseMatches() {
        val failures = mutableListOf<String>()
        for (case in cases) {
            val id = case["id"]!!.jsonPrimitive.content
            val body = case["body"]!!.jsonArray.joinToString("\n") { it.jsonPrimitive.content }
            val sender = case["sender"]!!.jsonPrimitive.content
            val expected = canonical(case["expect"]!!)
            val actual = canonical(flatten(BankSms.parse(body, sender)))
            if (expected != actual) failures += "$id\n  expected: $expected\n  actual:   $actual"
        }
        assertEquals(emptyList(), failures, "corpus mismatches:\n" + failures.joinToString("\n"))
    }
}

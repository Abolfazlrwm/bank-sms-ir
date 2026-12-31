package io.github.abolfazlrwm.banksms

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.io.File
import java.util.Locale

/** The canonical JSON shape (spec/SPEC.md §2), identical to Python `to_dict()`. */
internal fun ParsedSms.toJson(): JsonElement {
    fun ref(value: AccountRef?): JsonElement = value?.let {
        JsonObject(
            mapOf(
                "kind" to JsonPrimitive(it.kind.wire),
                "number" to JsonPrimitive(it.number),
                "last4" to JsonPrimitive(it.last4),
            ),
        )
    } ?: JsonNull
    val dateJson: JsonElement = date?.let {
        JsonObject(
            mapOf(
                "raw" to JsonPrimitive(it.raw),
                "year" to JsonPrimitive(it.year),
                "month" to JsonPrimitive(it.month),
                "day" to JsonPrimitive(it.day),
                "hour" to JsonPrimitive(it.hour),
                "minute" to JsonPrimitive(it.minute),
                "second" to JsonPrimitive(it.second),
                "gregorian" to JsonPrimitive(it.gregorian),
            ),
        )
    } ?: JsonNull
    return JsonObject(
        mapOf(
            "kind" to JsonPrimitive(kind.wire),
            "bank" to JsonPrimitive(bank),
            "bankName" to JsonPrimitive(bankName),
            "senderVerified" to JsonPrimitive(senderVerified),
            "direction" to JsonPrimitive(direction?.wire),
            "amount" to JsonPrimitive(amount),
            "balance" to JsonPrimitive(balance),
            "fee" to JsonPrimitive(fee),
            "unit" to JsonPrimitive(unit.wire),
            "channel" to JsonPrimitive(channel.wire),
            "account" to ref(account),
            "counterparty" to ref(counterparty),
            "merchant" to JsonPrimitive(merchant),
            "terminalId" to JsonPrimitive(terminalId),
            "date" to dateJson,
        ),
    )
}

private fun parseItem(item: JsonObject): JsonElement = BankSms.parse(
    text = item["text"]!!.jsonPrimitive.content,
    sender = item["sender"]?.jsonPrimitive?.contentOrNull,
    strict = item["strict"]?.jsonPrimitive?.booleanOrNull ?: true,
)?.toJson() ?: JsonNull

private fun probe(item: JsonObject, tag: String): JsonElement {
    val category = Locale.Category.FORMAT
    val previous = Locale.getDefault(category)
    return try {
        Locale.setDefault(category, Locale.forLanguageTag(tag))
        parseItem(item)
    } catch (error: NumberFormatException) {
        // Keep the remaining probes runnable without exposing the offending text.
        JsonObject(mapOf("error" to JsonPrimitive(error.javaClass.simpleName)))
    } finally {
        Locale.setDefault(category, previous)
    }
}

fun main(args: Array<String>) {
    require(args.size == 2 && args.all { it.isNotEmpty() }) { "usage: parityDump -Pinput=in.json -Poutput=out.json" }
    val inputs = Json.parseToJsonElement(File(args[0]).readText(Charsets.UTF_8)).jsonArray
    val results = inputs.map { element ->
        val item = element.jsonObject
        val locales = item["probeLocales"]?.jsonArray ?: return@map parseItem(item)
        val tags = locales.map { it.jsonPrimitive.content }
        JsonObject(tags.associateWith { tag -> probe(item, tag) })
    }
    File(args[1]).writeText(JsonArray(results).toString(), Charsets.UTF_8)
}

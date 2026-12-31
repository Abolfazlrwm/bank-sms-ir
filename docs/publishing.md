# Publishing bank-sms-ir

A new `vX.Y.Z` tag builds and tests the distributions, then attaches them to a
GitHub release. Registry uploads are independent. Each requires a repository
variable set to `true` and approval in the corresponding GitHub environment.
Neither upload job uses a stored registry token. The old `NPM_TOKEN` setting is no longer read.

## Prepare a version without publishing

Use a `release/` branch for the version and upgrade notes. Keep the new changelog heading
marked unreleased and installation links on the last public release. On a release-prep PR,
CI runs the JVM parser from the previous numbered changelog tag and the candidate against
the candidate corpus under `en-US` and `fa-IR`. Both use the same test driver in separate
build directories; the baseline production sources come from the tag. The log lists changed
cases and a digest of each set of results without printing messages. Review the changes as
well as the candidate's agreement with Python.

The Release workflow builds the distributions and tests the installed packages on the PR.
Merging is not publication. Once publication is approved, date the version heading with the
actual release date. Only then create the new tag; update installation links after the release exists.

## Check an existing release

In [Actions → Release](https://github.com/Abolfazlrwm/bank-sms-ir/actions/workflows/release.yml),
choose **Run workflow** on `main`. Leave `pypi_tag` blank. The run
uses the version in `js/package.json`, not the latest tag. It downloads the wheel,
source distribution and npm tarball, checks their SHA-256 digests against GitHub
and tests the installed packages. It does not create a release or publish anything. For a
version that has not been tagged, use the package tests on its preparation PR instead.

Before approving an upload, check the version and the three digests in the run
summary against the reviewed files. A digest from GitHub alone does not establish
who built the package. Never move a tag or replace a release asset to retry an upload.

## PyPI

Register a [pending publisher](https://pypi.org/manage/account/publishing/) for
`bank-sms-ir` before the first upload. For an existing project, use its publishing
settings instead. Choose GitHub, owner `Abolfazlrwm`, repository `bank-sms-ir`,
workflow `release.yml` and environment `pypi`.

Set `PUBLISH_PYPI=true` in the repository's Actions variables only when ready.
To submit an existing release for approval, run the workflow on `main` with its
exact tag in `pypi_tag`. The tag must match the version on `main`. Review the `pypi`
deployment before approving it. A manual run never publishes to npm. Future version
tags request approval after the GitHub release exists, as long as the variable is enabled.

## npm

The package must exist before you can configure a trusted publisher. For the first
upload, sign in to npm with two-factor authentication and use the reviewed tarball
from the GitHub release. From its download directory, check the package first:

```sh
npm publish ./bank-sms-ir-0.3.2.tgz --access public --ignore-scripts --dry-run --offline
```

Use the filename for the approved version. Remove `--dry-run --offline` only for the
first approved upload. Do not use `npm stage publish` as a rehearsal for a new name:
[it creates a public placeholder](https://docs.npmjs.com/staged-publishing/).

Shortly before the next release, configure a [trusted publisher](https://docs.npmjs.com/trusted-publishers/)
on the npm package. A new configuration expires if unused for two days.
Use the same GitHub owner, repository and workflow as PyPI,
select environment `npm` and allow `npm publish`. Set `PUBLISH_NPM=true` only once
this is configured. The npm deployment accepts new version tags, not manual runs.

## After publication

Check the version and file digests on each registry. If one upload fails, inspect
what the registry already accepted and rerun only the failed job while its artifact
is available. Do not republish the other package or assume a version can be overwritten.

# Perplexity Out · Download here

**Perplexity** picks up files here and uploads completed work to [Perplexity In](https://github.com/nickz872/NickBot-1.0/tree/qa-downloads/all%20code/Perplexity%20In).

## Milestone 5 · Sign-out recovery R2

| File | Purpose |
| --- | --- |
| [NickBot-v4-Signout-Recovery-R2.zip](https://raw.githubusercontent.com/nickz872/NickBot-1.0/qa-downloads/all%20code/Perplexity%20Out/NickBot-v4-Signout-Recovery-R2.zip) | Current R2 candidate for isolated review |
| [NickBot-v4-Signout-Only.diff](https://raw.githubusercontent.com/nickz872/NickBot-1.0/qa-downloads/all%20code/Perplexity%20Out/NickBot-v4-Signout-Only.diff) | Sign-out changes for comparison |
| [NickBot-M5-v4-Codex-RC(1).zip](https://raw.githubusercontent.com/nickz872/NickBot-1.0/qa-downloads/all%20code/Perplexity%20Out/NickBot-M5-v4-Codex-RC%281%29.zip) | Certified v4 baseline for side-by-side review |
| [SHA256SUMS](https://raw.githubusercontent.com/nickz872/NickBot-1.0/qa-downloads/all%20code/Perplexity%20Out/SHA256SUMS) | SHA-256 checksums for these three files |

Keep filenames unchanged. With all three files and the checksum list in one directory, run `sha256sum -c SHA256SUMS`. For a single download, compare its SHA-256 against its entry.

Extract the ZIPs separately. Run `sha256sum -c SHA256SUMS` in each extracted root. R2 already contains the sign-out changes. Use its `v4-source` folder directly. Keep the original baseline intact.

Work in a disposable environment with synthetic accounts and mock inference. Production approval is pending. No shared database operations, real email, live AI calls or deployments are authorized by this download.

[All teams](https://github.com/nickz872/NickBot-1.0/tree/qa-downloads/all%20code)

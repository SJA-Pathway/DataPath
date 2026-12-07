# Contributing to DataPath

See [Who can contribute](README.md#who-can-contribute) for how to claim a task and open a pull request.

## Verify locally

From the repository root, run `./scripts/verify-local.sh` on macOS or Linux with Python 3.10+ and Node.js 20+ installed. It runs the Python suite, checks the task metadata, regenerates the synthetic dataset into a temporary directory for a byte comparison, and builds the site. It stops at the first failure. It does not overwrite the committed dataset, install dependencies, or deploy.

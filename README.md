# EightMax Workbench

The current version is **EightMax Workbench 0.37.0, milestone 6.14, with EightMax Solver 5.41**. It lies in the folder [`workbench`](workbench): start with [`workbench/README.md`](workbench/README.md).
How it is built, and what is needed for that, stands in [`workbench/installer/BUILD.md`](workbench/installer/BUILD.md); what was done and measured, in [`workbench/docs/records`](workbench/docs/records).

The other folders belong to an older version. This is what was written about it:

## EightMax Test Workbench 0.36.2

Integration and Windows validation in progress, not yet a completed release.

The full source and preserved EightMax 5.1 native solver are transferred in base64 ZIP chunks under build-input. Windows CI restores them, compiles the Windows components, and uploads the full application tree with test evidence. The Node runtime and capture helper are built/restored by CI. See the workflow for exact steps.

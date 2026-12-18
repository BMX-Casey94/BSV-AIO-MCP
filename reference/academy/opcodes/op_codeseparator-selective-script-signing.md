> For the complete documentation index, see [llms.txt](https://hub.bsvblockchain.org/llms.txt). Markdown versions of documentation pages are available by appending `.md` to page URLs; this page is available as [Markdown](https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/cryptographic-functions/op_codeseparator-selective-script-signing.md). Agents can also search and read this documentation through its [MCP server](https://hub.bsvblockchain.org/~gitbook/mcp).

# OP\_CODESEPARATOR: Selective Script Signing

<figure><img src="https://3421145409-files.gitbook.io/~/files/v0/b/gitbook-x-prod.appspot.com/o/spaces%2FRTEKu4E7Fvtss3GI9CYU%2Fuploads%2F1aBQIowUpaWdQfUk0HBv%2F692ee6d0c328a0726840462c.gif?alt=media&amp;token=66210178-c86a-4734-8829-d47e5146a39a" alt=""><figcaption></figcaption></figure>

OP\_CODESEPARATOR controls **which portions of a script** are included when creating and verifying signatures.

| Opcode            | Input   | Output  | Description                                                                                                                            |
| ----------------- | ------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| OP\_CODESEPARATOR | Nothing | Nothing | Marks a boundary in the script. Signature verification operations only consider script content after the most recent OP\_CODESEPARATOR |

#### OP\_CODESEPARATOR Example: Witnessed Contract

**scriptSig:**

```
<witness_signature> <witness_public_key> <witness_name> <signatory_signature>
```

**scriptPubKey:**

```
OP_CODESEPARATOR
<contract_hash> OP_DROP
<signatory_public_key> OP_CHECKSIGVERIFY
OP_CODESEPARATOR
<witness_statement> OP_2DROP
OP_CHECKSIG
```

This pattern allows the witness to attest to the signing party's identity **without seeing the full contract content**. The witness signs only the witness statement, not the contract hash.


---

# Agent Instructions
This documentation is published with GitBook. GitBook is the documentation platform designed so that both humans and AI agents can read, navigate, and reason over technical content effectively. Learn more at gitbook.com.

## Querying This Documentation
If you need additional information that is not directly available in this page, you can query the documentation by asking a question.

Perform an HTTP GET request on the following URL with the `ask` and `goal` query parameters:

```
GET https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/cryptographic-functions/op_codeseparator-selective-script-signing.md?ask=<question>&goal=<user_goal>
```

`ask` is the immediate question: it should be specific, self-contained, and written in natural language.
`goal` is what the user is ultimately trying to achieve, the reason they need the answer. Sharing it helps GitBook give you a better, more relevant answer. A goal is most helpful when it describes the outcome the user wants rather than restating the question. For example, with `ask=how do I create an API token`, a goal like `automate deployments from our CI pipeline` lets GitBook tailor the answer to that use case.

The response will contain a direct answer to the question and relevant excerpts and sources from the documentation.

Use this mechanism when the answer is not explicitly present in the current page, you need clarification or additional context, or you want to retrieve related documentation sections.

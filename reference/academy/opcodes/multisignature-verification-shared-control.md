> For the complete documentation index, see [llms.txt](https://hub.bsvblockchain.org/llms.txt). Markdown versions of documentation pages are available by appending `.md` to page URLs; this page is available as [Markdown](https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/cryptographic-functions/multisignature-verification-shared-control.md). Agents can also search and read this documentation through its [MCP server](https://hub.bsvblockchain.org/~gitbook/mcp).

# Multisignature Verification: Shared Control

Multisignature scripts require **multiple signatures** from different parties to authorize spending, enabling applications like joint accounts, escrow services, and corporate treasuries.

#### OP\_CHECKMULTISIG: Multiple Signature Verification

| Opcode            | Input                                         | Output       | Description                                                                    |
| ----------------- | --------------------------------------------- | ------------ | ------------------------------------------------------------------------------ |
| OP\_CHECKMULTISIG | x sig1 sig2 ... \<n> pubkey1 pubkey2 ... \<m> | TRUE / FALSE | Verifies that at least M signatures match public keys from the N provided keys |

**Critical ordering requirement:** Signatures must appear in the same order as their corresponding public keys.

**The "Multisig Bug":** Due to an off-by-one error, OP\_CHECKMULTISIG removes one extra value from the stack. Script spenders must add a dummy value (typically OP\_0) before the signatures.

**Example: 2-of-3 Multisig**

```
OP_0 <sig1> <sig2> OP_2 <pubkey1> <pubkey2> <pubkey3> OP_3 OP_CHECKMULTISIG
```

This requires any 2 signatures from 3 possible signers—commonly used for escrow (buyer, seller, arbiter).


---

# Agent Instructions
This documentation is published with GitBook. GitBook is the documentation platform designed so that both humans and AI agents can read, navigate, and reason over technical content effectively. Learn more at gitbook.com.

## Querying This Documentation
If you need additional information that is not directly available in this page, you can query the documentation by asking a question.

Perform an HTTP GET request on the following URL with the `ask` and `goal` query parameters:

```
GET https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/cryptographic-functions/multisignature-verification-shared-control.md?ask=<question>&goal=<user_goal>
```

`ask` is the immediate question: it should be specific, self-contained, and written in natural language.
`goal` is what the user is ultimately trying to achieve, the reason they need the answer. Sharing it helps GitBook give you a better, more relevant answer. A goal is most helpful when it describes the outcome the user wants rather than restating the question. For example, with `ask=how do I create an API token`, a goal like `automate deployments from our CI pipeline` lets GitBook tailor the answer to that use case.

The response will contain a direct answer to the question and relevant excerpts and sources from the documentation.

Use this mechanism when the answer is not explicitly present in the current page, you need clarification or additional context, or you want to retrieve related documentation sections.

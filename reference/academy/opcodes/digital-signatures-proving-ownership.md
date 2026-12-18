> For the complete documentation index, see [llms.txt](https://hub.bsvblockchain.org/llms.txt). Markdown versions of documentation pages are available by appending `.md` to page URLs; this page is available as [Markdown](https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/cryptographic-functions/digital-signatures-proving-ownership.md). Agents can also search and read this documentation through its [MCP server](https://hub.bsvblockchain.org/~gitbook/mcp).

# Digital Signatures: Proving Ownership

<figure><img src="https://3421145409-files.gitbook.io/~/files/v0/b/gitbook-x-prod.appspot.com/o/spaces%2FRTEKu4E7Fvtss3GI9CYU%2Fuploads%2FEqn1qOl731IRolUA823b%2F692ee690d3f13498afb958d0.gif?alt=media&amp;token=531f5c1d-43cd-4d2d-900c-7b975049fa93" alt=""><figcaption></figcaption></figure>

While hash functions verify **data integrity**, digital signatures verify **authorization**—whether someone has the right to spend funds. Bitcoin uses **Elliptic Curve Digital Signature Algorithm (ECDSA)** with the **secp256k1 curve**.

**Important Identity Distinction:** Digital signatures alone do not establish human identity. They only prove that someone possessing a specific private key authorized a transaction.

#### Single Signature Verification:&#x20;

#### OP\_CHECKSIG

| Opcode             | Input      | Output         | Description                                                               |
| ------------------ | ---------- | -------------- | ------------------------------------------------------------------------- |
| OP\_CHECKSIG       | sig pubkey | TRUE / FALSE   | Verifies the signature against the public key for the current transaction |
| OP\_CHECKSIGVERIFY | sig pubkey | Nothing / fail | Same as OP\_CHECKSIG, but executes OP\_VERIFY afterward                   |

**Pay-to-Public-Key-Hash (P2PKH) Example:**

```
<signature> <public_key> 
OP_DUP OP_HASH160 <pubkey_hash> OP_EQUALVERIFY OP_CHECKSIG 
```

This pattern ensures both that the correct public key is provided and that a valid signature for that key is present.


---

# Agent Instructions
This documentation is published with GitBook. GitBook is the documentation platform designed so that both humans and AI agents can read, navigate, and reason over technical content effectively. Learn more at gitbook.com.

## Querying This Documentation
If you need additional information that is not directly available in this page, you can query the documentation by asking a question.

Perform an HTTP GET request on the following URL with the `ask` and `goal` query parameters:

```
GET https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/cryptographic-functions/digital-signatures-proving-ownership.md?ask=<question>&goal=<user_goal>
```

`ask` is the immediate question: it should be specific, self-contained, and written in natural language.
`goal` is what the user is ultimately trying to achieve, the reason they need the answer. Sharing it helps GitBook give you a better, more relevant answer. A goal is most helpful when it describes the outcome the user wants rather than restating the question. For example, with `ask=how do I create an API token`, a goal like `automate deployments from our CI pipeline` lets GitBook tailor the answer to that use case.

The response will contain a direct answer to the question and relevant excerpts and sources from the documentation.

Use this mechanism when the answer is not explicitly present in the current page, you need clarification or additional context, or you want to retrieve related documentation sections.

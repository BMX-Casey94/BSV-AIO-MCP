> For the complete documentation index, see [llms.txt](https://hub.bsvblockchain.org/llms.txt). Markdown versions of documentation pages are available by appending `.md` to page URLs; this page is available as [Markdown](https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/op_nop-op_ver/op_checksigverify.md). Agents can also search and read this documentation through its [MCP server](https://hub.bsvblockchain.org/~gitbook/mcp).

# OP\_CHECKSIGVERIFY

<figure><img src="https://3421145409-files.gitbook.io/~/files/v0/b/gitbook-x-prod.appspot.com/o/spaces%2FRTEKu4E7Fvtss3GI9CYU%2Fuploads%2FZg6xkhjTJ6oawV2mtVx3%2FOp1.gif?alt=media&amp;token=d61c7ec7-28e5-4bb5-a7ed-05b675fffd50" alt=""><figcaption></figcaption></figure>

**OP\_CHECKSIGVERIFY** performs an ECDSA signature check consuming the top two values on the stack and allows the script to continue processing if the signature is valid.

| **Word**           | **Hex** | **Input**  | **Output**     | **Description**                                                                     |
| ------------------ | ------- | ---------- | -------------- | ----------------------------------------------------------------------------------- |
| OP\_CHECKSIGVERIFY | 0xad    | sig pubkey | Nothing / fail | Same as OP\_CHECKSIG, but runs OP\_VERIFY afterward. Fails if signature is invalid. |

**Example:**

```
<signature> <public_key> OP_CHECKSIGVERIFY
```

If the signature is invalid, the OP\_CHECKSIGVERIFY opcode causes the script to terminate and fail. This is a basic signature check script occasionally used by transactions on the network, although most wallets favor Pay To Public Key Hash (P2PKH) as the default script format.


---

# Agent Instructions
This documentation is published with GitBook. GitBook is the documentation platform designed so that both humans and AI agents can read, navigate, and reason over technical content effectively. Learn more at gitbook.com.

## Querying This Documentation
If you need additional information that is not directly available in this page, you can query the documentation by asking a question.

Perform an HTTP GET request on the following URL with the `ask` and `goal` query parameters:

```
GET https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/op_nop-op_ver/op_checksigverify.md?ask=<question>&goal=<user_goal>
```

`ask` is the immediate question: it should be specific, self-contained, and written in natural language.
`goal` is what the user is ultimately trying to achieve, the reason they need the answer. Sharing it helps GitBook give you a better, more relevant answer. A goal is most helpful when it describes the outcome the user wants rather than restating the question. For example, with `ask=how do I create an API token`, a goal like `automate deployments from our CI pipeline` lets GitBook tailor the answer to that use case.

The response will contain a direct answer to the question and relevant excerpts and sources from the documentation.

Use this mechanism when the answer is not explicitly present in the current page, you need clarification or additional context, or you want to retrieve related documentation sections.

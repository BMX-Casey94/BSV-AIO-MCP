> For the complete documentation index, see [llms.txt](https://hub.bsvblockchain.org/llms.txt). Markdown versions of documentation pages are available by appending `.md` to page URLs; this page is available as [Markdown](https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/op_nop-op_ver/op_checkmultisigverify.md). Agents can also search and read this documentation through its [MCP server](https://hub.bsvblockchain.org/~gitbook/mcp).

# OP\_CHECKMULTISIGVERIFY

<figure><img src="https://3421145409-files.gitbook.io/~/files/v0/b/gitbook-x-prod.appspot.com/o/spaces%2FRTEKu4E7Fvtss3GI9CYU%2Fuploads%2FCOsUf30xhIJMeI1eikys%2Fcheck.gif?alt=media&amp;token=6ee2a55b-c268-4ce1-8c41-89b6554d6e4c" alt=""><figcaption></figcaption></figure>

**OP\_CHECKMULTISIGVERIFY** performs an ECDSA signature check consuming up to i items from the stack, where n is the number of public keys in the group, m is the number of signatures needed and i = n + m + 3. If the multisignature condition is valid, the script continues to process.

| **Word**                | **Hex** | **Input**                               | **Output**     | **Description**                                                                          |
| ----------------------- | ------- | --------------------------------------- | -------------- | ---------------------------------------------------------------------------------------- |
| OP\_CHECKMULTISIGVERIFY | 0xaf    | x sig1 sig2 ... \<n> pub1 pub2 ... \<m> | Nothing / fail | Same as OP\_CHECKMULTISIG, but runs OP\_VERIFY afterward. Fails if multisig check fails. |

**Example:**

```
OP_0 <signature_1> <signature_3> OP_2 <public_key_1> <public_key_2> <public_key_3> OP_3 OP_CHECKMULTISIGVERIFY
```

*Note: The first item pushed using OP\_0 is called the junk item, required due to an off-by-one bug in the original implementation.*

In this example, n = 2 and m = 3 so there are 2(signatures) + 3(pubkeys) + 2(indicators) + 1(junk item) = 8 items consumed from the stack. To spend an output with this multisignature script, the user must submit a junk item and 2 valid signatures corresponding to 2 of the public keys in the list, in the correct order.


---

# Agent Instructions
This documentation is published with GitBook. GitBook is the documentation platform designed so that both humans and AI agents can read, navigate, and reason over technical content effectively. Learn more at gitbook.com.

## Querying This Documentation
If you need additional information that is not directly available in this page, you can query the documentation by asking a question.

Perform an HTTP GET request on the following URL with the `ask` and `goal` query parameters:

```
GET https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/op_nop-op_ver/op_checkmultisigverify.md?ask=<question>&goal=<user_goal>
```

`ask` is the immediate question: it should be specific, self-contained, and written in natural language.
`goal` is what the user is ultimately trying to achieve, the reason they need the answer. Sharing it helps GitBook give you a better, more relevant answer. A goal is most helpful when it describes the outcome the user wants rather than restating the question. For example, with `ask=how do I create an API token`, a goal like `automate deployments from our CI pipeline` lets GitBook tailor the answer to that use case.

The response will contain a direct answer to the question and relevant excerpts and sources from the documentation.

Use this mechanism when the answer is not explicitly present in the current page, you need clarification or additional context, or you want to retrieve related documentation sections.

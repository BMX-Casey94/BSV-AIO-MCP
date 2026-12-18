> For the complete documentation index, see [llms.txt](https://hub.bsvblockchain.org/llms.txt). Markdown versions of documentation pages are available by appending `.md` to page URLs; this page is available as [Markdown](https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/op_nop-op_ver/op_numequalverify.md). Agents can also search and read this documentation through its [MCP server](https://hub.bsvblockchain.org/~gitbook/mcp).

# OP\_NUMEQUALVERIFY

<figure><img src="https://3421145409-files.gitbook.io/~/files/v0/b/gitbook-x-prod.appspot.com/o/spaces%2FRTEKu4E7Fvtss3GI9CYU%2Fuploads%2FMy35pqTBbqrofgzXXRgL%2Fop.gif?alt=media&amp;token=67c71218-90fe-451e-a4ed-797a7d634492" alt=""><figcaption></figcaption></figure>

**OP\_NUMEQUALVERIFY** only allows the script to continue processing if the top two data items on the stack have identical integer values. If the data items are not numerically equal, the opcode causes the script to terminate and fail. This is useful when values are being calculated which may finish with uncertain bytevector lengths.

| **Word**           | **Hex** | **Input** | **Output**     | **Description**                                                                                  |
| ------------------ | ------- | --------- | -------------- | ------------------------------------------------------------------------------------------------ |
| OP\_NUMEQUALVERIFY | 0x9d    | a b       | Nothing / fail | Returns true if numbers are equal, otherwise fails. More efficient than OP\_NUMEQUAL OP\_VERIFY. |

**Example:**

```
OP_4 OP_SPLIT OP_DROP OP_1 OP_NUMEQUALVERIFY
```


---

# Agent Instructions
This documentation is published with GitBook. GitBook is the documentation platform designed so that both humans and AI agents can read, navigate, and reason over technical content effectively. Learn more at gitbook.com.

## Querying This Documentation
If you need additional information that is not directly available in this page, you can query the documentation by asking a question.

Perform an HTTP GET request on the following URL with the `ask` and `goal` query parameters:

```
GET https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/op_nop-op_ver/op_numequalverify.md?ask=<question>&goal=<user_goal>
```

`ask` is the immediate question: it should be specific, self-contained, and written in natural language.
`goal` is what the user is ultimately trying to achieve, the reason they need the answer. Sharing it helps GitBook give you a better, more relevant answer. A goal is most helpful when it describes the outcome the user wants rather than restating the question. For example, with `ask=how do I create an API token`, a goal like `automate deployments from our CI pipeline` lets GitBook tailor the answer to that use case.

The response will contain a direct answer to the question and relevant excerpts and sources from the documentation.

Use this mechanism when the answer is not explicitly present in the current page, you need clarification or additional context, or you want to retrieve related documentation sections.

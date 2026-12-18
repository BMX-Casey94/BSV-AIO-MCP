> For the complete documentation index, see [llms.txt](https://hub.bsvblockchain.org/llms.txt). Markdown versions of documentation pages are available by appending `.md` to page URLs; this page is available as [Markdown](https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/stack-data-queries/understanding-op_size.md). Agents can also search and read this documentation through its [MCP server](https://hub.bsvblockchain.org/~gitbook/mcp).

# Understanding OP\_SIZE

<figure><img src="https://3421145409-files.gitbook.io/~/files/v0/b/gitbook-x-prod.appspot.com/o/spaces%2FRTEKu4E7Fvtss3GI9CYU%2Fuploads%2FZX6V0YJI3WBBwLdhhlAr%2Fsize.gif?alt=media&amp;token=fc90e29d-06cf-42f2-9818-25c0b245a103" alt=""><figcaption></figcaption></figure>

**OP\_SIZE** measures the byte length of the top stack item and pushes that length as a new item. Unlike OP\_DEPTH which counts items, OP\_SIZE measures **data size** in bytes.

#### Basic Operation

```
Stack: <data> (where data = 0x11223344, 4 bytes)
OP_SIZE
Stack: <data> 4
```

The number **4** appears because the **data is 4 bytes long**. Crucially, **the original data remains** on the stack—OP\_SIZE duplicates length information without consuming the data.

**Key insight:** OP\_SIZE tells you "how big is this item" without removing or modifying the item itself.

<figure><img src="https://3421145409-files.gitbook.io/~/files/v0/b/gitbook-x-prod.appspot.com/o/spaces%2FRTEKu4E7Fvtss3GI9CYU%2Fuploads%2F1diMuo9kOI5b7s3U8suE%2Fbefore.png?alt=media&amp;token=8b233f1f-e490-40d6-b18e-b07659fd612c" alt=""><figcaption></figcaption></figure>


---

# Agent Instructions
This documentation is published with GitBook. GitBook is the documentation platform designed so that both humans and AI agents can read, navigate, and reason over technical content effectively. Learn more at gitbook.com.

## Querying This Documentation
If you need additional information that is not directly available in this page, you can query the documentation by asking a question.

Perform an HTTP GET request on the following URL with the `ask` and `goal` query parameters:

```
GET https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/stack-data-queries/understanding-op_size.md?ask=<question>&goal=<user_goal>
```

`ask` is the immediate question: it should be specific, self-contained, and written in natural language.
`goal` is what the user is ultimately trying to achieve, the reason they need the answer. Sharing it helps GitBook give you a better, more relevant answer. A goal is most helpful when it describes the outcome the user wants rather than restating the question. For example, with `ask=how do I create an API token`, a goal like `automate deployments from our CI pipeline` lets GitBook tailor the answer to that use case.

The response will contain a direct answer to the question and relevant excerpts and sources from the documentation.

Use this mechanism when the answer is not explicitly present in the current page, you need clarification or additional context, or you want to retrieve related documentation sections.

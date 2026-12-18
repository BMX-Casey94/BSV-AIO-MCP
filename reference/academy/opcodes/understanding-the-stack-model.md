> For the complete documentation index, see [llms.txt](https://hub.bsvblockchain.org/llms.txt). Markdown versions of documentation pages are available by appending `.md` to page URLs; this page is available as [Markdown](https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/stack-operations/understanding-the-stack-model.md). Agents can also search and read this documentation through its [MCP server](https://hub.bsvblockchain.org/~gitbook/mcp).

# Understanding the Stack Model

<figure><img src="https://3421145409-files.gitbook.io/~/files/v0/b/gitbook-x-prod.appspot.com/o/spaces%2FRTEKu4E7Fvtss3GI9CYU%2Fuploads%2FlHcgoNEIGrPiMesCplar%2FLIFO.png?alt=media&amp;token=f858d94e-d5d7-4be7-aeec-6f194d376031" alt=""><figcaption></figcaption></figure>

Before diving into specific operations, it's essential to visualize **how the stack works**. Think of it like a **stack of plates**—you can only add or remove from the top. This **Last-In-First-Out (LIFO)** behavior means the **most recently added item** is the **first one accessed**.

Bitcoin Script operations are grouped into **three main categories** based on what they do to the stack:

* **Duplicators** – Copy items to create additional references
* **Eliminators** – Remove items that are no longer needed
* **Relocators** – Move items to different positions

Each operation **modifies the stack state** without changing the actual values. This distinction is crucial: **stack operations reorganize data**, while other opcodes (covered in later chapters) **perform calculations** on that data.

**Key Concept:** Stack position matters. Most opcodes work with items at **specific depths**—often the **top one or two items**. Stack operations let you bring the **right data to the right position at the right time**.


---

# Agent Instructions
This documentation is published with GitBook. GitBook is the documentation platform designed so that both humans and AI agents can read, navigate, and reason over technical content effectively. Learn more at gitbook.com.

## Querying This Documentation
If you need additional information that is not directly available in this page, you can query the documentation by asking a question.

Perform an HTTP GET request on the following URL with the `ask` and `goal` query parameters:

```
GET https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/stack-operations/understanding-the-stack-model.md?ask=<question>&goal=<user_goal>
```

`ask` is the immediate question: it should be specific, self-contained, and written in natural language.
`goal` is what the user is ultimately trying to achieve, the reason they need the answer. Sharing it helps GitBook give you a better, more relevant answer. A goal is most helpful when it describes the outcome the user wants rather than restating the question. For example, with `ask=how do I create an API token`, a goal like `automate deployments from our CI pipeline` lets GitBook tailor the answer to that use case.

The response will contain a direct answer to the question and relevant excerpts and sources from the documentation.

Use this mechanism when the answer is not explicitly present in the current page, you need clarification or additional context, or you want to retrieve related documentation sections.

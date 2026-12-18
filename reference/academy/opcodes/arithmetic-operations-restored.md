> For the complete documentation index, see [llms.txt](https://hub.bsvblockchain.org/llms.txt). Markdown versions of documentation pages are available by appending `.md` to page URLs; this page is available as [Markdown](https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/historical-opcodes-and-chronicle-restoration/arithmetic-operations-restored.md). Agents can also search and read this documentation through its [MCP server](https://hub.bsvblockchain.org/~gitbook/mcp).

# Arithmetic Operations Restored

The Chronicle Release restored all historically disabled opcodes, returning Bitcoin Script to the functionality Satoshi originally designed.

#### Arithmetic Operations Restored

Chronicle restored the fundamental arithmetic opcodes that enable mathematical operations beyond addition and subtraction.

| Opcode      | Input | Output | Restored Function                 |
| ----------- | ----- | ------ | --------------------------------- |
| **OP\_MUL** | a b   | a×b    | Multiplies two numbers            |
| **OP\_DIV** | a b   | a÷b    | Divides a by b (integer division) |
| **OP\_MOD** | a b   | a%b    | Returns remainder of a÷b          |

**Why these matter:**

Before Chronicle, multiplying two numbers required complex workarounds using repeated addition. Now you can simply use **OP\_MUL**. Division and modulo operations enable mathematical algorithms that were previously impractical.

**Example: Calculating compound interest**

```
<principal> <rate> OP_MUL <100> OP_DIV <principal> OP_ADD
# Result: principal + (principal × rate / 100)
```


---

# Agent Instructions
This documentation is published with GitBook. GitBook is the documentation platform designed so that both humans and AI agents can read, navigate, and reason over technical content effectively. Learn more at gitbook.com.

## Querying This Documentation
If you need additional information that is not directly available in this page, you can query the documentation by asking a question.

Perform an HTTP GET request on the following URL with the `ask` and `goal` query parameters:

```
GET https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/historical-opcodes-and-chronicle-restoration/arithmetic-operations-restored.md?ask=<question>&goal=<user_goal>
```

`ask` is the immediate question: it should be specific, self-contained, and written in natural language.
`goal` is what the user is ultimately trying to achieve, the reason they need the answer. Sharing it helps GitBook give you a better, more relevant answer. A goal is most helpful when it describes the outcome the user wants rather than restating the question. For example, with `ask=how do I create an API token`, a goal like `automate deployments from our CI pipeline` lets GitBook tailor the answer to that use case.

The response will contain a direct answer to the question and relevant excerpts and sources from the documentation.

Use this mechanism when the answer is not explicitly present in the current page, you need clarification or additional context, or you want to retrieve related documentation sections.

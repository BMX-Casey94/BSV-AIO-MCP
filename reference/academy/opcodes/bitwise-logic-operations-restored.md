> For the complete documentation index, see [llms.txt](https://hub.bsvblockchain.org/llms.txt). Markdown versions of documentation pages are available by appending `.md` to page URLs; this page is available as [Markdown](https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/historical-opcodes-and-chronicle-restoration/bitwise-logic-operations-restored.md). Agents can also search and read this documentation through its [MCP server](https://hub.bsvblockchain.org/~gitbook/mcp).

# Bitwise Logic Operations Restored

Chronicle restored the complete set of bitwise operations, enabling bit-level data manipulation:

| Opcode         | Input | Output | Restored Function              |
| -------------- | ----- | ------ | ------------------------------ |
| **OP\_AND**    | x1 x2 | x1\&x2 | Bitwise AND                    |
| **OP\_OR**     | x1 x2 | x1\|x2 | Bitwise OR                     |
| **OP\_XOR**    | x1 x2 | x1^x2  | Bitwise XOR (exclusive OR)     |
| **OP\_INVERT** | x     | \~x    | Bitwise NOT (inverts all bits) |

**Practical applications:**

**Bit masking:** Extracting specific bits from a byte

```
<data> 0x0F OP_AND  # Keeps only lower 4 bits
```

**Flag checking:** Testing whether specific bits are set&#x20;

```
<flags> <mask> OP_AND <mask> OP_EQUAL
```


---

# Agent Instructions
This documentation is published with GitBook. GitBook is the documentation platform designed so that both humans and AI agents can read, navigate, and reason over technical content effectively. Learn more at gitbook.com.

## Querying This Documentation
If you need additional information that is not directly available in this page, you can query the documentation by asking a question.

Perform an HTTP GET request on the following URL with the `ask` and `goal` query parameters:

```
GET https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/historical-opcodes-and-chronicle-restoration/bitwise-logic-operations-restored.md?ask=<question>&goal=<user_goal>
```

`ask` is the immediate question: it should be specific, self-contained, and written in natural language.
`goal` is what the user is ultimately trying to achieve, the reason they need the answer. Sharing it helps GitBook give you a better, more relevant answer. A goal is most helpful when it describes the outcome the user wants rather than restating the question. For example, with `ask=how do I create an API token`, a goal like `automate deployments from our CI pipeline` lets GitBook tailor the answer to that use case.

The response will contain a direct answer to the question and relevant excerpts and sources from the documentation.

Use this mechanism when the answer is not explicitly present in the current page, you need clarification or additional context, or you want to retrieve related documentation sections.

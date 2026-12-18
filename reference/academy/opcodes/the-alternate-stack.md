> For the complete documentation index, see [llms.txt](https://hub.bsvblockchain.org/llms.txt). Markdown versions of documentation pages are available by appending `.md` to page URLs; this page is available as [Markdown](https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/stack-operations/the-alternate-stack.md). Agents can also search and read this documentation through its [MCP server](https://hub.bsvblockchain.org/~gitbook/mcp).

# The Alternate Stack

<figure><img src="https://3421145409-files.gitbook.io/~/files/v0/b/gitbook-x-prod.appspot.com/o/spaces%2FRTEKu4E7Fvtss3GI9CYU%2Fuploads%2FguRdSUKjrBXElBhxit52%2Falter.gif?alt=media&amp;token=fc3d8b77-27a3-4a9b-86b6-391f11d47e3c" alt=""><figcaption></figcaption></figure>

Bitcoin Script provides a **secondary stack**—the **alternate stack (altstack)**—for **temporary data storage**. This is particularly useful in **complex scripts** where you need to **"set aside" values temporarily** while processing other data.

| Word              | Input   | Output  | Description                                |
| ----------------- | ------- | ------- | ------------------------------------------ |
| `OP_TOALTSTACK`   | x1      | (alt)x1 | Moves top item to altstack                 |
| `OP_FROMALTSTACK` | (alt)x1 | x1      | Moves top altstack item back to main stack |

The altstack operates on the same **LIFO principle**—the **last item moved to it** is the **first retrieved**.

\[Diagram: Main stack and alternate stack side-by-side, showing items moving between them]

#### Practical Pattern: Temporary Storage

```
// Store a value for later x1 x2 x3 OP_TOALTSTACK // Main stack: x1 x2 // Altstack: x3 // Do operations with x1 and x2 OP_ADD // Main stack: (x1+x2) // Retrieve stored value OP_FROMALTSTACK // Main stack: (x1+x2) x3
```

#### Advanced Example: Multi-Path Verification

The altstack enables **elegant solutions** for scripts with **multiple execution paths** where you need to **track state across branches**:

```
// Store path identifier on altstack OP_1SUB OP_DUP OP_TOALTSTACK OP_NOTIF // Path 1: Multi-sig 2 <pubkey1> <pubkey2> 2 OP_CHECKMULTISIG OP_FROMALTSTACK OP_DROP OP_ELSE // Path 2: Single sig OP_FROMALTSTACK OP_1SUB OP_NOTIF <pubkey> OP_CHECKSIG OP_ELSE OP_FALSE OP_RETURN OP_ENDIF OP_ENDIF 
```

By storing the **path identifier** on the altstack, the script can check it later without **cluttering the main stack** during signature verification.


---

# Agent Instructions
This documentation is published with GitBook. GitBook is the documentation platform designed so that both humans and AI agents can read, navigate, and reason over technical content effectively. Learn more at gitbook.com.

## Querying This Documentation
If you need additional information that is not directly available in this page, you can query the documentation by asking a question.

Perform an HTTP GET request on the following URL with the `ask` and `goal` query parameters:

```
GET https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/stack-operations/the-alternate-stack.md?ask=<question>&goal=<user_goal>
```

`ask` is the immediate question: it should be specific, self-contained, and written in natural language.
`goal` is what the user is ultimately trying to achieve, the reason they need the answer. Sharing it helps GitBook give you a better, more relevant answer. A goal is most helpful when it describes the outcome the user wants rather than restating the question. For example, with `ask=how do I create an API token`, a goal like `automate deployments from our CI pipeline` lets GitBook tailor the answer to that use case.

The response will contain a direct answer to the question and relevant excerpts and sources from the documentation.

Use this mechanism when the answer is not explicitly present in the current page, you need clarification or additional context, or you want to retrieve related documentation sections.

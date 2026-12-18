> For the complete documentation index, see [llms.txt](https://hub.bsvblockchain.org/llms.txt). Markdown versions of documentation pages are available by appending `.md` to page URLs; this page is available as [Markdown](https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/stack-data-queries/example-token-transfer-validation.md). Agents can also search and read this documentation through its [MCP server](https://hub.bsvblockchain.org/~gitbook/mcp).

# Example: Token Transfer Validation

Token protocols often require specific data formats. Stack queries enforce these requirements:

```
// Expect: <amount> <token_id> <recipient_address> 
OP_DEPTH OP_3 OP_EQUAL OP_VERIFY 
 
// Validate amount (1-8 bytes) 
OP_SIZE OP_1 OP_GREATERTHANOREQUAL 
OP_SIZE OP_8 OP_LESSTHANOREQUAL 
OP_BOOLAND OP_VERIFY 
 
// Validate token_id (exactly 32 bytes) 
OP_SWAP OP_SIZE OP_32 OP_EQUAL OP_VERIFY 
 
// Validate recipient (exactly 20 bytes for address hash) 
OP_SWAP OP_SIZE OP_20 OP_EQUAL OP_VERIFY 
 
// Continue with transfer logic 
<token_transfer_validation> 
```

**Validation layers:**

1. **Structure:** Exactly 3 inputs required
2. **Amount format:** 1-8 bytes (reasonable integer range)
3. **Token ID format:** 32 bytes (standard hash)
4. **Address format:** 20 bytes (standard RIPEMD-160 hash)


---

# Agent Instructions
This documentation is published with GitBook. GitBook is the documentation platform designed so that both humans and AI agents can read, navigate, and reason over technical content effectively. Learn more at gitbook.com.

## Querying This Documentation
If you need additional information that is not directly available in this page, you can query the documentation by asking a question.

Perform an HTTP GET request on the following URL with the `ask` and `goal` query parameters:

```
GET https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/stack-data-queries/example-token-transfer-validation.md?ask=<question>&goal=<user_goal>
```

`ask` is the immediate question: it should be specific, self-contained, and written in natural language.
`goal` is what the user is ultimately trying to achieve, the reason they need the answer. Sharing it helps GitBook give you a better, more relevant answer. A goal is most helpful when it describes the outcome the user wants rather than restating the question. For example, with `ask=how do I create an API token`, a goal like `automate deployments from our CI pipeline` lets GitBook tailor the answer to that use case.

The response will contain a direct answer to the question and relevant excerpts and sources from the documentation.

Use this mechanism when the answer is not explicitly present in the current page, you need clarification or additional context, or you want to retrieve related documentation sections.

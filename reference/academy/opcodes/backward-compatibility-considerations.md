> For the complete documentation index, see [llms.txt](https://hub.bsvblockchain.org/llms.txt). Markdown versions of documentation pages are available by appending `.md` to page URLs; this page is available as [Markdown](https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/historical-opcodes-and-chronicle-restoration/backward-compatibility-considerations.md). Agents can also search and read this documentation through its [MCP server](https://hub.bsvblockchain.org/~gitbook/mcp).

# Backward Compatibility Considerations

Chronicle was designed to maintain **full backward compatibility** through transaction versioning:

* **Legacy transactions continue working:** Pre-Chronicle transactions validate under their original rulesets
* **Version-based activation:** Restored opcodes are available in Chronicle-version transactions
* **No chain split:** Universal agreement on version-based opcode availability
* **Smooth transition:** Scripts can be written to work across versions using OP\_VERIF

### Development Best Practices

**Choose Appropriate Opcodes:**

```
# Good: Direct multiplication
<a> <b> OP_MUL

# Avoid: Complex workaround when OP_MUL is available
<a> <b> OP_DUP OP_ADD OP_ADD ...
```

**Use version opcodes for compatibility:**

```
# Ensure Chronicle features are available
OP_VER OP_3 OP_GREATERTHANOREQUAL OP_VERIFY
<data1> <data2> OP_CAT  # Safe to use OP_C
```

**Leverage string manipulation for efficiency:**

```
# Extract specific data ranges efficiently
<message> OP_8 OP_LEFT  # Header
<message> OP_8 OP_32 OP_SUBSTR  # Body
<message> OP_4 OP_RIGHT  # Footer
```

**Test thoroughly:** Restored opcodes need testing for edge cases

**Document version requirements:** Specify minimum transaction version for your scripts


---

# Agent Instructions
This documentation is published with GitBook. GitBook is the documentation platform designed so that both humans and AI agents can read, navigate, and reason over technical content effectively. Learn more at gitbook.com.

## Querying This Documentation
If you need additional information that is not directly available in this page, you can query the documentation by asking a question.

Perform an HTTP GET request on the following URL with the `ask` and `goal` query parameters:

```
GET https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/historical-opcodes-and-chronicle-restoration/backward-compatibility-considerations.md?ask=<question>&goal=<user_goal>
```

`ask` is the immediate question: it should be specific, self-contained, and written in natural language.
`goal` is what the user is ultimately trying to achieve, the reason they need the answer. Sharing it helps GitBook give you a better, more relevant answer. A goal is most helpful when it describes the outcome the user wants rather than restating the question. For example, with `ask=how do I create an API token`, a goal like `automate deployments from our CI pipeline` lets GitBook tailor the answer to that use case.

The response will contain a direct answer to the question and relevant excerpts and sources from the documentation.

Use this mechanism when the answer is not explicitly present in the current page, you need clarification or additional context, or you want to retrieve related documentation sections.

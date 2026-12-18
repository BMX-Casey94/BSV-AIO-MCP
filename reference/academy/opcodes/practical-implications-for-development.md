> For the complete documentation index, see [llms.txt](https://hub.bsvblockchain.org/llms.txt). Markdown versions of documentation pages are available by appending `.md` to page URLs; this page is available as [Markdown](https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/historical-opcodes-and-chronicle-restoration/practical-implications-for-development.md). Agents can also search and read this documentation through its [MCP server](https://hub.bsvblockchain.org/~gitbook/mcp).

# Practical Implications for Development

## Capability Expansion: What's Now Possible

### Mathematical Algorithms On-Chain

**Interest calculations:**

```
<principal> <annual_rate> OP_MUL 
<36500> OP_DIV <days> OP_MUL
<principal> OP_ADD
```

**Proportional distribution:**

```
<total_amount> <owner_share> OP_MUL
<total_shares> OP_DIV
```

### Complex Data Structures

**Building Merkle proofs:**

```
<leaf_hash> <sibling_hash> OP_CAT
OP_SHA256
<next_sibling> OP_CAT
OP_SHA256
```

**Parsing transaction components:**

```
<tx_reference> OP_32 OP_SPLIT  # Separate txid from index
OP_SWAP
OP_4 OP_LEFT  # Extract first 4 bytes of index
```

&#x20;

**Extracting data fields:**

```
<structured_data> OP_5 OP_LEFT  # Get header
<structured_data> OP_5 OP_SUBSTR  # Get middle section
```

### Version-Aware Scripts

**Adaptive functionality:**

```
OP_VER OP_3 OP_GREATERTHANOREQUAL
OP_IF
  # Use Chronicle features
  <data> OP_SHA512
OP_ELSE
  # Use pre-Chronicle approach
  <data> OP_SHA256
OP_ENDIF
```


---

# Agent Instructions
This documentation is published with GitBook. GitBook is the documentation platform designed so that both humans and AI agents can read, navigate, and reason over technical content effectively. Learn more at gitbook.com.

## Querying This Documentation
If you need additional information that is not directly available in this page, you can query the documentation by asking a question.

Perform an HTTP GET request on the following URL with the `ask` and `goal` query parameters:

```
GET https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/historical-opcodes-and-chronicle-restoration/practical-implications-for-development.md?ask=<question>&goal=<user_goal>
```

`ask` is the immediate question: it should be specific, self-contained, and written in natural language.
`goal` is what the user is ultimately trying to achieve, the reason they need the answer. Sharing it helps GitBook give you a better, more relevant answer. A goal is most helpful when it describes the outcome the user wants rather than restating the question. For example, with `ask=how do I create an API token`, a goal like `automate deployments from our CI pipeline` lets GitBook tailor the answer to that use case.

The response will contain a direct answer to the question and relevant excerpts and sources from the documentation.

Use this mechanism when the answer is not explicitly present in the current page, you need clarification or additional context, or you want to retrieve related documentation sections.

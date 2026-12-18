> For the complete documentation index, see [llms.txt](https://hub.bsvblockchain.org/llms.txt). Markdown versions of documentation pages are available by appending `.md` to page URLs; this page is available as [Markdown](https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/stack-data-queries/combining-stack-queries.md). Agents can also search and read this documentation through its [MCP server](https://hub.bsvblockchain.org/~gitbook/mcp).

# Combining Stack Queries

The real power of stack queries emerges when combining **OP\_DEPTH** and **OP\_SIZE** with conditional logic to create sophisticated validation patterns.

### Example: Adaptive Payment Script

```
OP_DEPTH OP_1 OP_EQUAL OP_IF 
  // Single input: validate it's a 65-byte signature 
  OP_SIZE OP_65 OP_EQUAL OP_VERIFY 
  <pubkey> OP_CHECKSIG 
OP_ELSE 
  // Multiple inputs: validate format and check multisig 
  OP_SIZE OP_33 OP_EQUAL OP_VERIFY  // Verify pubkey size 
  OP_SWAP 
  OP_SIZE OP_65 OP_EQUAL OP_VERIFY  // Verify signature size 
  OP_CHECKSIG 
OP_ENDIF 
```

&#x20;

**What this achieves:**

1. **Depth check:** Determines input pattern (signature-only vs pubkey+signature)
2. **Size validation:** Ensures each input meets expected byte length
3. **Format enforcement:** Rejects malformed data before cryptographic operations
4. **Signature verification:** Checks authentication after validation

**Why combine queries:**

* **Layered validation:** Check structure, then format, then content
* **Early failure:** Reject invalid inputs before expensive operations
* **Clear error points:** Each check identifies specific validation failure
* **Efficiency:** Avoid unnecessary computation on malformed data

<figure><img src="https://3421145409-files.gitbook.io/~/files/v0/b/gitbook-x-prod.appspot.com/o/spaces%2FRTEKu4E7Fvtss3GI9CYU%2Fuploads%2FcqqOvWgOntG8T1L1Xvwu%2Fsiza.gif?alt=media&amp;token=2aa26750-1927-49d0-84dd-5960d76fc57e" alt=""><figcaption></figcaption></figure>


---

# Agent Instructions
This documentation is published with GitBook. GitBook is the documentation platform designed so that both humans and AI agents can read, navigate, and reason over technical content effectively. Learn more at gitbook.com.

## Querying This Documentation
If you need additional information that is not directly available in this page, you can query the documentation by asking a question.

Perform an HTTP GET request on the following URL with the `ask` and `goal` query parameters:

```
GET https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/stack-data-queries/combining-stack-queries.md?ask=<question>&goal=<user_goal>
```

`ask` is the immediate question: it should be specific, self-contained, and written in natural language.
`goal` is what the user is ultimately trying to achieve, the reason they need the answer. Sharing it helps GitBook give you a better, more relevant answer. A goal is most helpful when it describes the outcome the user wants rather than restating the question. For example, with `ask=how do I create an API token`, a goal like `automate deployments from our CI pipeline` lets GitBook tailor the answer to that use case.

The response will contain a direct answer to the question and relevant excerpts and sources from the documentation.

Use this mechanism when the answer is not explicitly present in the current page, you need clarification or additional context, or you want to retrieve related documentation sections.

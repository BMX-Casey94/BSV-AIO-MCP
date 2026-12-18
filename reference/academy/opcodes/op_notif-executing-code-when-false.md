> For the complete documentation index, see [llms.txt](https://hub.bsvblockchain.org/llms.txt). Markdown versions of documentation pages are available by appending `.md` to page URLs; this page is available as [Markdown](https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/bitwise-transform/op_notif-executing-code-when-false.md). Agents can also search and read this documentation through its [MCP server](https://hub.bsvblockchain.org/~gitbook/mcp).

# OP\_NOTIF - Executing Code When False

<figure><img src="https://3421145409-files.gitbook.io/~/files/v0/b/gitbook-x-prod.appspot.com/o/spaces%2FRTEKu4E7Fvtss3GI9CYU%2Fuploads%2F8gr5GBFPhe3JrlxZrC3R%2F692d9a87cd0a1ace8785ef1f.gif?alt=media&amp;token=3de6ba10-995e-4373-805a-9776f5f7f2b1" alt=""><figcaption></figcaption></figure>

**OP\_NOTIF** is the logical inverse of OP\_IF. It executes the enclosed code block when the top stack item represents a **false value** (zero or empty).

#### Basic OP\_NOTIF structure:

```
<Expression>
OP_NOTIF
  <False action>
OP_ENDIF
```

#### How OP\_NOTIF evaluates stack values:

* **Zero or empty array** → Code block executes
* **Non-zero values** → Code block is skipped
* The top stack item is **consumed** by OP\_NOTIF

#### Comparison of OP\_IF vs OP\_NOTIF behavior:

| **Stack Top Value** | **OP\_IF Behavior** | **OP\_NOTIF Behavior** |
| ------------------- | ------------------- | ---------------------- |
| **Non-zero (TRUE)** | Execute block       | Skip block             |
| **Zero (FALSE)**    | Skip block          | Execute block          |
| **Empty array**     | Skip block          | Execute block          |

#### When to use OP\_NOTIF:

Use OP\_NOTIF when you want to execute code specifically on **failure conditions** or to implement **inverse logic** without adding negation operations. It's particularly useful for fallback spending conditions.

#### Practical example:

```
<primary_signature> <primary_pubkey> OP_CHECKSIG
OP_NOTIF
  <backup_signature> <backup_pubkey> OP_CHECKSIGVERIFY
OP_ENDIF
```

This script first attempts to validate with the primary signature. If primary signature fails (returns FALSE), **OP\_NOTIF**executes the backup verification, providing a **fallback spending path** when primary credentials aren't available.

**Grammar requirement:** Like OP\_IF, every OP\_NOTIF must have a matching **OP\_ENDIF**.


---

# Agent Instructions
This documentation is published with GitBook. GitBook is the documentation platform designed so that both humans and AI agents can read, navigate, and reason over technical content effectively. Learn more at gitbook.com.

## Querying This Documentation
If you need additional information that is not directly available in this page, you can query the documentation by asking a question.

Perform an HTTP GET request on the following URL with the `ask` and `goal` query parameters:

```
GET https://hub.bsvblockchain.org/higher-learning/bsv-academy/bsv-opcodes/bitwise-transform/op_notif-executing-code-when-false.md?ask=<question>&goal=<user_goal>
```

`ask` is the immediate question: it should be specific, self-contained, and written in natural language.
`goal` is what the user is ultimately trying to achieve, the reason they need the answer. Sharing it helps GitBook give you a better, more relevant answer. A goal is most helpful when it describes the outcome the user wants rather than restating the question. For example, with `ask=how do I create an API token`, a goal like `automate deployments from our CI pipeline` lets GitBook tailor the answer to that use case.

The response will contain a direct answer to the question and relevant excerpts and sources from the documentation.

Use this mechanism when the answer is not explicitly present in the current page, you need clarification or additional context, or you want to retrieve related documentation sections.

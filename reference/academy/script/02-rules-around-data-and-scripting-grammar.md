> For the complete documentation index, see [llms.txt](https://hub.bsvblockchain.org/llms.txt). Markdown versions of documentation pages are available by appending `.md` to page URLs; this page is available as [Markdown](https://hub.bsvblockchain.org/higher-learning/bsv-academy/introduction-to-bitcoin-script/chapter-2-basic-script-syntax/02-rules-around-data-and-scripting-grammar.md). Agents can also search and read this documentation through its [MCP server](https://hub.bsvblockchain.org/~gitbook/mcp).

# 02 - Rules Around Data and Scripting Grammar

All data items in Bitcoin Script are a byte sequence. Some operations interpret their parameters as numeric or boolean values and require the item to fulfil the specifications of those types. Some operations produce items on the stack which are valid numeric or boolean values.

A byte sequence has a length and a value. The length of the byte sequence must be an integer greater or equal to zero and less than or equal to 2^32-1 (UINT32\_MAX).

When a value is being treated as an integer, the most significant bit of the value is used to represent sign, with 1 indicating a negative value, and 0 indicating a positive value. The magnitude of its value is the same regardless of the sign bit's status.

Hexadecimal values 0x80, 0x0080, 0x00000080 are treated by arithmetic opcodes as 'negative zero'. Note the little endian notation. A script that terminates with a negative zero value on its stack will fail.

The byte sequence of length zero is called a “null item”.

Any data item can be interpreted as a boolean value. If the data item consists entirely of bytes with value zero (including negative zero), or the data item is a null item, then the boolean value of the item is false. Otherwise, the boolean value of the item is true.

A data item can be interpreted as a numeric value. The numeric value is encoded in a byte sequence using little-endian notation. When script items are processed using opcodes that perform mathematical functions, the node will treat any byte sequence of up to 750,000 bytes length as a numeric value, allowing for 'bignum' calculations to be performed in script.

### Formal Grammar for Bitcoin Script

The Formal Grammar for Bitcoin Script is defined as part of the Bitcoin protocol. This contains the full set of approved opcodes and their exact spelling and function.

#### Script components

The complete script consists of two sections, the unlockScript (scriptSig) and the lockScript (scriptPubKey). The locking script is from the transaction output that is being spent, while the unlocking script is included in the transaction input that is spending the output.

<figure><img src="https://3421145409-files.gitbook.io/~/files/v0/b/gitbook-x-prod.appspot.com/o/spaces%2FRTEKu4E7Fvtss3GI9CYU%2Fuploads%2Fgit-blob-f1936b14caa6f3d5fa9e833d51bf578bff94cad4%2Fscriptsig.gif?alt=media" alt=""><figcaption></figcaption></figure>

#### Valid opcodes for unlockScript elements

Current consensus rules state that an unlockScript can only contain the first 96 opcodes, which allow constants and data to be pushed onto the stack. This requirement is a part of Validity of Script Consensus Rule, defined later.

<figure><img src="https://3421145409-files.gitbook.io/~/files/v0/b/gitbook-x-prod.appspot.com/o/spaces%2FRTEKu4E7Fvtss3GI9CYU%2Fuploads%2Fgit-blob-dc502207803c42d77d34b34c255dd56e4c9b6979%2Funlockingscript.gif?alt=media" alt=""><figcaption></figcaption></figure>

#### IF loops

A branching operator (OP\_IF or OP\_NOTIF) must have a matching OP\_ENDIF.

<figure><img src="https://3421145409-files.gitbook.io/~/files/v0/b/gitbook-x-prod.appspot.com/o/spaces%2FRTEKu4E7Fvtss3GI9CYU%2Fuploads%2Fgit-blob-6ea1503edbc22539065b68db7b437f83c34aba69%2FIFNOTIF.gif?alt=media" alt=""><figcaption></figcaption></figure>

An OP\_ELSE can only be included between a branching operator and OP\_ENDIF pair. There can only be at most one OP\_ELSE between a branching operator and an OP\_ENDIF.

<figure><img src="https://3421145409-files.gitbook.io/~/files/v0/b/gitbook-x-prod.appspot.com/o/spaces%2FRTEKu4E7Fvtss3GI9CYU%2Fuploads%2Fgit-blob-3c3f050bcc45164ccfdc881e69177ef0b61286b0%2Fopelse.gif?alt=media" alt=""><figcaption></figcaption></figure>

#### OP\_RETURN

OP\_RETURN may appear at any location in a valid script. The functionality of OP\_RETURN has been restored and is defined later in the section on opcodes. Grammatically, any bytes after an OP\_RETURN that is not in a branch block are not evaluated and there are no grammatical requirements for those bytes.

Note that disabled operations are part of this grammar. A disabled operation is grammatically correct but will produce a failure if executed.

### Validity of Script Rule

The inputs and outputs of a transaction must be grammatically valid, as defined by the formal grammar rules from the previous page.

The unlocking scripts used in transaction inputs may only contain PUSHDATA operations, as defined by the formal grammar above.

Currently, the following 5 opcodes are disabled: OP\_2MUL, OP\_2DIV, OP\_VER, OP\_VERIF, OP\_VERNOTIF.

### Numeric Value Size Rule

For a byte sequence to validly represent a numeric value, the length of the byte sequence must be less than or equal to 750,000 bytes. A byte sequence that is larger than this is a valid byte sequence but is not a valid numeric value.

<figure><img src="https://3421145409-files.gitbook.io/~/files/v0/b/gitbook-x-prod.appspot.com/o/spaces%2FRTEKu4E7Fvtss3GI9CYU%2Fuploads%2Fgit-blob-3559eac509f8e3f62d03c8961e7371d2edf9d4ac%2Fnumericvaluesize.gif?alt=media" alt=""><figcaption><p>This animation is INCORRECT and must be fixed both here and in Introduction to Infrastructure</p></figcaption></figure>

Note that while some operations require parameters to be valid numeric values, they may produce byte sequences which are not valid numeric values (for example, OP\_MUL may produce a byte sequence which is too large to validly represent a numeric value).

### Clean Stack Rule

The Clean Stack Rule requires that a valid solution leave just one non-zero value on the stack. This means you must remove any other data items from the stack in order to be able to solve a script correctly.

The clean stack rule is a later addition to the node client system and is not a fixed element of the Bitcoin protocol. It is possible that this rule may be removed in future.

### Other rules

There are a multitude of other rules that define usage of the Bitcoin network, which are both set protocol level rules that cannot change, and flexible, consensus generated usage limits that give node operators the flexibility to create a flexible and useful environment for network users. For a deeper insight into these rules, please consider doing Introduction to Bitcoin Infrastructure.


---

# Agent Instructions
This documentation is published with GitBook. GitBook is the documentation platform designed so that both humans and AI agents can read, navigate, and reason over technical content effectively. Learn more at gitbook.com.

## Querying This Documentation
If you need additional information that is not directly available in this page, you can query the documentation by asking a question.

Perform an HTTP GET request on the following URL with the `ask` and `goal` query parameters:

```
GET https://hub.bsvblockchain.org/higher-learning/bsv-academy/introduction-to-bitcoin-script/chapter-2-basic-script-syntax/02-rules-around-data-and-scripting-grammar.md?ask=<question>&goal=<user_goal>
```

`ask` is the immediate question: it should be specific, self-contained, and written in natural language.
`goal` is what the user is ultimately trying to achieve, the reason they need the answer. Sharing it helps GitBook give you a better, more relevant answer. A goal is most helpful when it describes the outcome the user wants rather than restating the question. For example, with `ask=how do I create an API token`, a goal like `automate deployments from our CI pipeline` lets GitBook tailor the answer to that use case.

The response will contain a direct answer to the question and relevant excerpts and sources from the documentation.

Use this mechanism when the answer is not explicitly present in the current page, you need clarification or additional context, or you want to retrieve related documentation sections.

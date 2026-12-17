# Sparky Chat (Claude artifact edition)

The chat app hosted as a Claude artifact, with no server and no API key: https://claude.ai/artifact/WwacAZQCzafiHuTcvbowL5

- Claude answers through the artifact's `sample` capability, on the **viewer's own Claude account** (each person
  who opens it uses their own Claude usage, and is asked once to allow it).
- Model: Quick, Balanced or Most capable; effort Low, Medium or High; optional web search with sources; image attachments.
- Each viewer's chats are saved in their own private part of the artifact's database (`data/users/<id>`), which nobody
  else can read, not even the owner.
- Sparky (from `../sparky`, in embed mode) types along, thinks, types while Claude answers, and cheers when done.

Files served: this folder, plus `../sparky/index.html` and `../sparky/sprites/rig/*` under `sparky/`.
Declared capabilities: `sample` (images, web search), `db`, `user`.

Compared with `../chat` (the Node server on the Claude API with your key): no server or key needed and it can be
shared, but Claude's reasoning isn't shown, PDFs can't be attached, and you choose a model tier rather than a model id.

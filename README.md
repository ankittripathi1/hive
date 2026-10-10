# React + Tailwind + Vite Electrobun Template

A fast Electrobun desktop app template with React, Tailwind CSS, and Vite for hot module replacement (HMR).

## Getting Started

```bash
# Install dependencies
hutch run install

# Development without HMR (uses bundled assets)
hutch run dev

# Development with HMR (recommended)
hutch run dev:hmr

# Build for production
hutch run build:canary
```

## How HMR Works

When you run `hutch run dev:hmr`:

1. **Vite dev server** starts on `http://localhost:5173` with HMR enabled
2. **Electrobun** starts and detects the running Vite server
3. The app loads from the Vite dev server instead of bundled assets
4. Changes to React components update instantly without full page reload

When you run `hutch run dev` (without HMR):

1. Electrobun starts and loads from `views://mainview/index.html`
2. Vite rebuilds the bundled assets before Electrobun starts

## Project Structure

```
├── src/
│   ├── bun/
│   │   └── index.ts        # Main process (Electrobun/Cottontail)
│   └── mainview/
│       ├── App.tsx         # React app component
│       ├── main.tsx        # React entry point
│       ├── index.html      # HTML template
│       └── index.css       # Tailwind CSS
├── electrobun.config.ts    # Electrobun configuration
├── vite.config.ts          # Vite configuration
├── tailwind.config.js      # Tailwind configuration
└── package.json
```

## Customizing

- **React components**: Edit files in `src/mainview/`
- **Tailwind theme**: Edit `tailwind.config.js`
- **Vite settings**: Edit `vite.config.ts`
- **Window settings**: Edit `src/bun/index.ts`
- **App metadata**: Edit `electrobun.config.ts`

## Local coding with Ollama

Hive can run downloaded Ollama models for chat and coding through the existing
Claude Code runtime. No Claude API key or subscription is needed for local
inference. Claude Code must be installed (or available through the Agent SDK).

1. Install and open [Ollama](https://ollama.com), or run `ollama serve`.
2. Download a model with tool support, for example `ollama pull qwen3.5:4b`.
3. In Ollama settings, set context length to at least 64k for coding. Context
   consumes additional memory; a 16 GB laptop should start with a small model.
4. Restart Hive after updating it. Open the model picker, select **Ollama
   (local)**, and choose an installed model. Use **Refresh models** after
   downloading models or starting Ollama.

To configure only a coding model without changing the running server, create a
profile with its own context setting, then select `hive-qwen3.5:4b` in Hive:

```sh
curl http://localhost:11434/api/create -H 'Content-Type: application/json' -d '{
  "from": "qwen3.5:4b", "model": "hive-qwen3.5:4b",
  "parameters": {"num_ctx": 65536}, "stream": false
}'
```

The local picker shows downloaded models with completion and tool support;
cloud models and embeddings are excluded. Hive checks capabilities again before
starting a session. Sessions can read and edit files, run commands with Hive's
approval flow, resume conversations, and switch between local and cloud providers.
Local Auto accepts file edits and asks before shell commands; it does not use
Claude's cloud approval classifier. Switching the Queen to Ollama also makes her workers use her local
model by default, unless another provider or model is explicitly requested.

Local inference reports tokens and zero API cost. This does not measure electricity
or hardware cost. Reasoning controls and local context usage readings are not
exposed yet. Compaction is requested before 48k tokens; Ollama must actually be
configured with sufficient context. Small models can report tool support while
still performing poorly on real coding tasks.

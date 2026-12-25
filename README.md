# Vera

[ONE-LINE PITCH: e.g. "An AI fashion assistant that plans outfits around your wardrobe and the weather."]

**Live demo:** [PASTE YOUR VERCEL LINK, e.g. https://fashion-innovations.vercel.app]

![Screenshot](https://github.com/user-attachments/assets/0b6a6d36-0fa2-48f5-b93b-ed624ab490ab)
<!-- Add a screenshot to /public named screenshot.png, or change this path -->

## What it does

[2-3 sentences: who it is for, what problem it solves.]

### Features

- [Feature 1, e.g. AI outfit suggestions powered by Google Gemini]
- [Feature 2, e.g. Weather-aware recommendations]
- [Feature 3, e.g. Multi-agent workflow where specialised agents handle styling, shopping and planning]
- [Feature 4]

## How it works

- **Front end:** React single-page app built with Vite and TypeScript, styled with Tailwind CSS.
- **AI layer:** requests go through a serverless function (`api/gemini.ts`) that calls the Gemini API, so the API key never reaches the browser.
- **Agents:** `src/lib/agents.ts` [describe what the agents do].
- **Weather:** `src/lib/weather.ts` [describe the data source and how it feeds recommendations].

## Tech stack

| Area | Tools |
|------|-------|
| Framework | React, Vite, TypeScript |
| Styling | Tailwind CSS |
| AI | Google Gemini API |
| Hosting | Vercel (static front end plus serverless API route) |

## Run it locally

Requires Node.js 18 or higher.

```bash
git clone https://github.com/mastersflash19/Vera.git
cd Vera
npm install
```

Create a `.env.local` file in the project root:

```
GEMINI_API_KEY=your_key_here
```

Then start the app:

```bash
npm run dev
```

Open http://localhost:5173.

> Use the variable name your `api/gemini.ts` actually reads. Never commit `.env` files.

## Deployment

Deployed on Vercel. Add `GEMINI_API_KEY` under **Project Settings → Environment Variables**, then redeploy.

## Roadmap

## Roadmap

- [ ] User accounts and a saved wardrobe (database)
- [ ] Photo upload with AI clothing recognition
- [ ] Weekly outfit planner
- [ ] Evaluation tests for recommendation quality
- [ ] Automated tests and CI pipeline

## Author

**Tshephang Makgaloa**: [GitHub](https://github.com/mastersflash19) | shimanetshephang19@gmail.com

# Research-pilot

## Web UI

Start the Express server and plain HTML frontend with:

```sh
npm run ui
```

Open [http://localhost:3000](http://localhost:3000). Set `PORT` to use a
different port. Configure the Gemini credentials required by the pipeline in
`.env` before running research.

The UI accepts questions, uploads `.txt`, `.md`, `.csv`, `.json`, `.log`, and
`.pdf` files into `docs/`, and displays the research pipeline's cited Markdown
report. Follow-up questions continue in the same research session.

The Express API serves the frontend and provides `GET /api/health`,
`GET /api/docs`, `POST /api/upload` (multipart field `files`), and
`POST /api/research` (`question`, with optional `sessionId` for a follow-up).

## Deployment (Render + Vercel)

1. **Backend on Render**: Create a Blueprint or Web Service from this repo using
   `render.yaml` (`npm ci` / `npm run ui`, health check `/api/health`). Set
   `GOOGLE_API_KEY` (and optionally `CORS_ORIGIN` to your Vercel URL).
2. **Frontend on Vercel**: Import the repo in Vercel using `vercel.json`
   (`npm run build:frontend` -> `dist/`). Set `API_BASE_URL` in Vercel
   Environment Variables to your Render service URL (e.g.
   `https://research-pilot-api.onrender.com`) and deploy.

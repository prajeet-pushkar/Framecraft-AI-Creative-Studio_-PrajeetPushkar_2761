Framecraft: Full-Stack AI Creative Studio

Framecraft is a full-stack, layer-based AI creative studio built to design professional thumbnails, posters, and advertisements without the common limitations of standard AI image generators. Traditional text-to-image tools often bake garbled, misspelled typography directly into flattened images, making post-generation editing nearly impossible. Framecraft solves this by decoupling background artwork from foreground design elements through a two-stage AI pipeline.   

In Stage 1, Google Gemini (@google/genai) acts as an AI Art Director—expanding brief user prompts into structured JSON creative briefs containing copy, color palettes, layout geometry, brand logo retrieval, and vision-based lighting cues. 

In Stage 2, open diffusion models (FLUX.1 Schnell, FLUX.1 Dev, and Stable Diffusion 3.5 Large Turbo) generate photorealistic background scenes with intentional negative space. Users can then freely manipulate independent text, vector, image, and logo layers inside an interactive HTML5 Canvas editor featuring drag-and-drop snapping, undo/redo, version history, and background-only artwork remixing.   

Engineered with React 19, TypeScript, Vite, Tailwind CSS v4, and a same-origin Node.js/Express backend, Framecraft keeps API keys secure server-side and eliminates CORS issues via Base64 image proxying. To ensure uninterrupted free-tier reliability, the backend implements a 4-tier fallback chain across Hugging Face Inference API, ZeroGPU Spaces, AI Horde, and clean brand backdrops, while IndexedDB auto-saves projects locally for high-resolution PNG/JPG export.  

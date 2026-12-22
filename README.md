# Awesome AI Tools [![Awesome](https://awesome.re/badge.svg)](https://awesome.re)

> A curated catalog of **500+ AI tools** across **19 categories**.
> Browse the searchable directory at **https://docs.aliammari.dev**.

Find AI tools by task, then compare recorded pricing and open-source information in the [searchable directory](https://docs.aliammari.dev/en/). Download the CC0 catalog as [JSON](https://docs.aliammari.dev/api/tools.json) or [CSV](https://docs.aliammari.dev/api/tools.csv).

Search it from a terminal with `npx aifind find "free tool to transcribe meetings"`, or give an AI agent the [MCP server](mcp/README.md): `claude mcp add aifind -- npx -y aifind-mcp`.

[Correct an entry](https://github.com/aliammari1/awesome-ai-tools/issues/new?template=tool_update.yml), [verify a listing](https://github.com/aliammari1/awesome-ai-tools/issues/new?template=help_verify.yml), [suggest a tool](https://github.com/aliammari1/awesome-ai-tools/issues/new?template=tool_addition.yml), or read our [curation methodology](https://docs.aliammari.dev/en/about/methodology/).

> **Security Notice:** Every entry links to an independent third-party service or repository. Listing is not an endorsement or security guarantee—always review a tool's privacy policy, terms, and permissions before sharing sensitive data, API keys, or credentials, or running downloaded code. To report a compromised domain, phishing page, or malicious link, see our [security policy](SECURITY.md) (`contact@aliammari.dev`) or [report a broken link](https://github.com/aliammari1/awesome-ai-tools/issues/new?template=broken_link.yml).

## Contents

- [AI Agents](#ai-agents)
- [Productivity](#productivity)
- [Creativity & Design](#creativity--design)
- [Communication & Writing](#communication--writing)
- [Data Science & Analytics](#data-science--analytics)
- [Natural Language Processing](#natural-language-processing)
- [Computer Vision](#computer-vision)
- [Audio & Music](#audio--music)
- [Video & Media](#video--media)
- [Code Generation & Development](#code-generation--development)
- [AI Search & Research](#ai-search--research)
- [Large Language Models](#large-language-models)
- [Research & Education](#research--education)
- [Business & Marketing](#business--marketing)
- [Gaming & Entertainment](#gaming--entertainment)
- [No-Code/Low-Code AI](#no-codelow-code-ai)
- [AI Safety & Ethics](#ai-safety--ethics)
- [Miscellaneous](#miscellaneous)
- [Getting Started](#getting-started)

## AI Agents

Agent SDKs, autonomous systems, orchestration, tool use, memory, and browser automation.

- [Drevon](https://www.drevon.dev) - Mac app that connects to your Claude Code or Codex and turns it into an end-to-end GTM operator: research, grunt work, analysis and actions across your stack from a single prompt, in your own browser with your own logins.

### Agent Frameworks

- [OpenAI Agents SDK](https://openai.github.io/openai-agents-python/) - Lightweight framework for multi-agent workflows with handoffs and guardrails.
- [Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/overview) - Build agents on the same harness as Claude Code with tool use and MCP.
- [Google Agent Development Kit](https://adk.dev/) - Open-source toolkit for building and deploying multi-agent systems.
- [Pydantic AI](https://pydantic.dev/docs/ai/overview/) - Type-safe Python agent framework with structured outputs and validation.
- [Smolagents](https://github.com/huggingface/smolagents) - Hugging Face's minimal library for code-writing agents.
- [AgentScope](https://github.com/modelscope/agentscope) - Multi-agent platform with distributed orchestration and visual debugging.

### Agent Protocols & Tools

- [Model Context Protocol](https://modelcontextprotocol.io/) - Open standard for connecting AI agents to tools and data sources.
- [API.market MCP Gateway](https://api.market/mcp) - Hosted MCP gateway connecting AI agents to 1,500+ APIs for tool discovery, execution, usage checks, and subscriptions.
- [Datacircle](https://datacircle.dev/) - Benchmark directory and keyless MCP server for comparing Go-To-Market (GTM) APIs by accuracy, speed, and pricing.
- [Scalekit](https://www.scalekit.com/) - MCP gateway and integration platform connecting AI agents to 600+ apps with per-user OAuth and scoped tool calls.
- [System One API](https://system-one.dev/en/api) - Decision API and open-source TypeScript SDK returning structured choices, scores, and probabilities for AI agents.
- [ComputeFirst](https://computefirst.net/docs) - Free hosted MCP server of versioned, deterministic tools for AI agents, such as identifier validation, date math, CSV/JSON transforms, unit conversion and statistics; no API key or sign-up.
- [Lantern Works GPU Prices](https://thelanternworks.com/) - Free MCP server and public API for comparing cloud GPU rental prices across tracked providers, cheapest first, with vendor source pages, check times, recent price changes and GPU job cost estimates; no API key.

### Autonomous Agents

- [Manus](https://manus.im/) - General autonomous agent that executes multi-step real-world tasks.
- [LazySiren](https://lazysiren.com/landing) - AI-operated environment across browser, Android, and Windows that runs 50+ built-in apps and builds new apps on demand.

### Coding Agents

- [OpenHands](https://github.com/All-Hands-AI/OpenHands) - Open-source autonomous software-engineering agent (formerly OpenDevin).

### Agent Memory & State

- [Letta](https://www.letta.com/) - Framework for stateful agents with long-term memory (formerly MemGPT).
- [SoloPup Memory](https://github.com/OakcoderX/solopup-memory) - Open-source text-memory plugin for DeepSeek Harness with source references, project scopes, and revision history.

### Browser Automation

- [Browser Use](https://github.com/browser-use/browser-use) - Library that lets agents control a real browser to complete web tasks.

## Productivity

Scheduling, task management, project workflows, email, and day-to-day work automation.

- [AUTOMATER.ai](https://automater.ai/) - Tray app that keeps track of the AI coding agents you run, with a searchable library of past sessions, a flag when an agent is waiting on you, and usage tracking across providers.
- [InnerCanvas](https://innercanvas.app/) - Multilingual web app that turns guided drawing prompts such as House-Tree-Person into AI self-reflection reports.
- [OtterFill](https://otterfill.com/) - AI form filler that turns any form into clear questions, prefills answers from your documents, and cross-checks answers across your other forms.

### Time Management & Scheduling

- [Motion](https://www.usemotion.com/) - AI calendar scheduling with task automation.
- [Zoom AI Companion](https://www.zoom.com/en/products/ai-assistant/) - Agentic AI for meeting prep, notes, and calendar optimization.
- [Reclaim.ai](https://reclaim.ai/) - Intelligent calendar protection with Travel Timezone feature.
- [Clockwise](https://www.clockwise.com/) - AI-powered calendar optimization for teams with flexible holds.
- [Fathom](https://fathom.video/) - Free AI meeting recording and transcription with highlights.
- [Clockify](https://clockify.me) - Project time tracking with team analytics.
- [RescueTime](https://www.rescuetime.com/) - Automatic time tracking with AI insights and focus modes.
- [Focus@Will](https://www.focusatwill.com/) - Focus music service with personalized playlists.
- [Trevor AI](https://trevor.app/) - AI task scheduling and daily planning.
- [Timely](https://timelyapp.com/) - Automatic time tracking and project tagging.
- [Sunsama](https://sunsama.com/) - Daily planner with time-blocking and calendar integrations.
- [Morgen](https://morgen.so/) - Calendar app with scheduling and task integration.
- [Amie](https://amie.so/) - Beautiful calendar app with AI scheduling.
- [ExtraBrain](https://extrabrain.app/) - AI copilot for live interviews and meetings.
- [Meetini](https://meetini.net/) - Mac meeting and interview assistant with local live transcription, meeting notes, and cloud AI answer suggestions.
- [OneMira C1](https://onemira.com/products/c1) - Standalone AI voice recorder for meetings and calls with local AI summaries, speaker identification, and an MCP server.
- [Plainer](https://plainer.app/) - Workspace for notes and files with a planner view, timeboxing and an AI assistant whose changes you can undo.

### Task & Project Management

- [Notion](https://www.notion.so) - Workspace with AI features.
- [Todoist](https://todoist.com/) - Natural language task scheduling with AI.
- [Asana](https://asana.com) - Project management with AI-powered insights.
- [ClickUp](https://clickup.com/) - Productivity platform with AI automation.
- [Monday.com](https://monday.com/) - Work OS with AI workflow automation.
- [Taskade](https://www.taskade.com/) - AI workspace for managing projects, running agents and automating workflows.
- [Kuse](https://kuse.ai/) - AI task manager that extracts tasks from documents and knowledge.
- [Mem](https://mem.ai/) - AI-native note-taking and knowledge management.
- [Personal AI](https://personal.ai/) - AI chatbot for personal knowledge management.
- [Enhanciar](https://enhanciar.in/) - Company knowledge assistant that answers questions across Slack, Gmail, Notion, Drive, and GitHub with source links.
- [Richer Visions](https://richervisions.com/) - Explains uploaded PDFs and document photos in plain English, highlighting key terms, deadlines, and next steps.

### Email & Communication

- [Superhuman](https://superhuman.com/) - AI-powered email with voice features and smart shortcuts.
- [Shortwave](https://www.shortwave.com/) - AI email assistant with smart search.
- [Boomerang](https://www.boomeranggmail.com/) - Email scheduling with AI writing assistant.
- [SaneBox](https://www.sanebox.com) - AI email filtering and prioritization.
- [Spike](https://www.spikenow.com/) - Conversational email with AI features.
- [Pipp](https://pipp.so/) - Shared inbox for small support teams, with built-in Pipp AI and an MCP server so your own agent can work in it.

## Creativity & Design

Image generation, visual design, creative production, and design-assistance tools.

### Image Generation & Art

- [Midjourney](https://www.midjourney.com/) - AI image generator with draft mode and personalization.
- [DALL-E](https://openai.com/dall-e-3) - OpenAI's image generator integrated in ChatGPT.
- [FLUX](https://blackforestlabs.ai/) - Image models with multi-reference, 4MP resolution, pose control, and context-aware editing.
- [Recraft](https://recraft.ai/) - Design-focused generator with vector export, icons, and logos.
- [Stable Diffusion](https://stability.ai/stablediffusion) - Open-source image generation model with enhanced quality.
- [ComfyUI](https://github.com/comfyanonymous/ComfyUI) - Node-based UI for Stable Diffusion with workflows.
- [Ideogram](https://ideogram.ai/) - Model for text rendering and typography with Magic Prompt.
- [Reve](https://reve.ai/) - AI art with prompt adherence and multi-image editing.
- [Leonardo AI](https://leonardo.ai/) - AI art generation for creatives with fine-tuned control.
- [Adobe Firefly](https://firefly.adobe.com/) - Adobe's generative AI suite integrated in Creative Cloud.
- [DreamStudio](https://dreamstudio.ai/) - Stability AI's image generation interface.
- [NightCafe](https://nightcafe.studio/) - AI art generator with multiple algorithms.
- [Artbreeder](https://www.artbreeder.com/) - Collaborative AI art creation.
- [Freepik AI](https://www.freepik.com/ai) - AI image generator combining multiple models.
- [Playground AI](https://playground.com/) - Free AI image generator with mixed image editing.
- [Fotor AI](https://www.fotor.com/ai-image-generator/) - AI image generator with editing suite.
- [Krea AI](https://www.krea.ai/) - Real-time AI image generation with live canvas editing.
- [Google Imagen](https://deepmind.google/technologies/imagen/) - Google's photorealistic image model.
- [Jasper Art](https://www.jasper.ai/art) - AI art generation for marketers.
- [BlueWillow](https://www.bluewillow.ai/) - Free AI image generator.
- [Prisma](https://prisma-ai.com/) - Artistic photo filters.
- [Durofy](https://durofy.com/) - AI magazine cover generator that turns photos into styled covers with art-directed templates.
- [Imagera](https://imagera.ai/) - Multi-model AI studio for creating and editing images, video, voice, and music with consistent character IDs.
- [Kid Story](https://aikidstory.app/) - AI children's picture book generator that turns toy photos into consistent character illustrations with PDF export.
- [MakeImg](https://makeimg.ai/) - AI photo generator that turns text prompts or photos into new images using models such as Nano Banana 2.1, GPT Image 2.5, and FLUX.2 Pro.
- [PixGT](https://www.pixgt.cn/) - E-commerce image generator with product scenes, clothing try-on, and model swapping.
- [Seedream 5.5](https://seedream5-5.net/) - Web AI image generator and editor that works from text prompts or reference photos.
- [SpriteCanvas](https://spritecanvas.com/) - AI sprite animation generator that turns a text prompt or character image into 2D game animations and exports transparent PNG sprite sheets with a JSON atlas.
- [Stunna](https://stunna-app.com/) - AI photo editor for iPhone and Android offering camera-inspired film and flash looks, lighting fixes, and pose guides.
- [voxelyo](https://voxelyo.com/) - AI photo enhancer for Airbnb, Vrbo, and real estate listings with sky replacement and twilight conversion.

### Design Tools

- [Figma AI](https://www.figma.com/) - Design platform with AI features and auto layout.
- [Canva AI](https://www.canva.com/) - Design platform with Magic Design and background removal.
- [Framer](https://www.framer.com/) - Web design with AI site generation and responsive layouts.
- [Uizard](https://uizard.io/) - AI-powered design tool with wireframe-to-UI conversion.
- [Simplified AI](https://simplified.com/) - All-in-one AI platform for design, video, and content.
- [Kittl](https://www.kittl.com/) - AI design with vectorization, templates, and print-ready exports.
- [Penpot](https://penpot.app/) - Open-source design platform with AI features and collaboration.
- [Spline](https://spline.design/) - 3D design with AI generation and web export.
- [Mockup Photos](https://mockup.photos/) - AI-generated mockups with templates.
- [LogoAI](https://www.logoai.com/) - AI logo generator with brand kit creation.
- [Brandmark](https://brandmark.io/) - AI brand identity generator with color palettes.
- [Looka](https://looka.com/) - AI logo maker with full brand kit.
- [ProRemover](https://proremover.io/) - Browser AI tool to remove objects, people, text, and watermarks from photos.
- [AdDogs](https://www.addogs.ai/) - AI ad creative generator that clones winning ad designs and applies your product photo and brand identity.
- [APPLORE](https://applore.app/ai-app-icon-generator) - AI app icon generator with a reference library of 18,000+ real App Store and Google Play icons.
- [Breatic](https://github.com/orime-org/breatic) - Collaborative workspace combining shared documents, an AI media canvas, and reviewable agent proposals.
- [DESIGN:OS Studio](https://jangtrinh.github.io/design-os-studio/) - Free GPU-accelerated native interface design tool built in Rust that opens Figma files and exposes MCP tools for agents.
- [EditableImage](https://editableimage.com/) - Converts flat images into editable PowerPoint slides, draw.io diagrams, layered PSD files, or formatted Markdown.
- [Klaruvo](https://www.powersoftware.app/en-US/product/detail/klaruvo) - Desktop AI image editor for object and watermark removal that runs fully offline, with cutout, upscaling and batch processing.
- [Launch Automation Redesign](https://launchautomation.ai/redesign) - Provides one free homepage redesign preview every 30 days with two free revisions and an SEO report on sampled public pages; finished working websites are available as a paid service.
- [objekto.io](https://objekto.io/en) - Designs multi-part, 3D-printable objects from text, photos, or sketches with printability checks and assembly guides.
- [RoomLab.app](https://roomlab.app/) - AI interior design and property tool for virtual staging, restyling, decluttering, renders, and walkthrough videos.
- [RoomMaker AI](https://roommakerai.org/) - AI room designer that redesigns a room from a photo, previews renovation changes, stages furniture, and drafts floor plan concepts.

## Communication & Writing

Writing, content creation, translation, localization, and communication assistance.

### Writing Assistants

- [Grammarly](https://www.grammarly.com/) - Grammar and style checker with GrammarlyGO AI and tone detection.
- [Jasper](https://www.jasper.ai/) - Content generation tool for marketing teams.
- [Copy.ai](https://www.copy.ai/) - Copywriting assistant with workflows.
- [Writesonic](https://writesonic.com/) - AI writing tool with SEO optimization and Chatsonic AI assistant.
- [Rytr](https://rytr.me/) - AI writing assistant for 40+ use cases in 30+ languages.
- [Koala Writer](https://koala.sh/) - AI article writer with SEO optimization and real-time data.
- [QuillBot](https://quillbot.com/) - AI paraphrasing, grammar, and plagiarism checker with Co-Writer.
- [ProWritingAid](https://prowritingaid.com/) - Writing editor with AI analysis and style suggestions.
- [Wordtune](https://www.wordtune.com/) - AI writing companion with rewriting, summarization, and tone adjustment.
- [Writer](https://writer.com/) - AI writing platform for teams with brand consistency and Palmyra LLMs.
- [Anyword](https://anyword.com/) - AI copywriting with performance prediction and brand voice.
- [Hypotenuse AI](https://hypotenuse.ai/) - AI content generator for e-commerce with product descriptions.
- [Type.ai](https://type.ai/) - AI writing with customizable LLM models and document editor.
- [Hyperwrite](https://hyperwriteai.com/) - Personal AI writing assistant with AutoWrite and TypeAhead.
- [Frase](https://www.frase.io/) - AI SEO content creation and optimization with SERP analysis.
- [Surfer SEO](https://surferseo.com/) - AI-powered content optimization with NLP analysis.
- [README Skills](https://github.com/Shiaoming123/readme-skills) - Evidence-first Agent Skill for auditing and writing repository-matched, multilingual READMEs.
- [AI eBook Pro](https://aiebookpro.com/) - AI eBook generator that writes a full book with chapters and a cover from one sentence, with PDF, EPUB and DOCX export.
- [DropSlop](https://dropslop.ai/) - Highlights phrases that match common AI writing patterns for editorial review, with API and MCP access.
- [Hypercritica](https://hypercritica.com/) - Whole-manuscript developmental editing with an editorial letter, comments, and tracked changes.

### Content Creation

- [Notion AI](https://www.notion.so/product/ai) - AI writing, Q&A, and agentic workflows with AI integration.
- [Google Workspace Studio](https://workspace.google.com/studio) - No-code AI agent builder for enterprise automation.
- [Lex](https://lex.page/) - AI-powered word processor for writers.
- [Sudowrite](https://www.sudowrite.com/) - AI writing partner for creative fiction.
- [Gamma](https://gamma.app/) - AI presentation and document generator.
- [Beautiful.ai](https://www.beautiful.ai/) - AI-powered presentation design.
- [Hemingway Editor](https://hemingwayapp.com/) - Readability-focused writing tool.
- [SocialBu](https://socialbu.com/) - AI-powered social media management for scheduling, publishing, and automating across X, Instagram, LinkedIn, Facebook, TikTok, and more.
- [ImagineYourBook](https://www.imagineyourbook.com/) - Web app that plans and drafts full manuscripts chapter by chapter, with series story bibles and Word/EPUB/Markdown export.
- [Multi Upload Tool](https://multi-upload-tool.com/) - Schedules one video to TikTok, YouTube Shorts, Instagram, Facebook, LinkedIn, Pinterest, Bluesky, Threads, and X from a dashboard, REST API, or MCP server that lets Claude, ChatGPT, and Cursor create posts.
- [Descriptra](https://descriptra.com/) - AI product description generator and GEO/SEO catalog optimizer for e-commerce in 22 languages.
- [CreatorSkills](https://creatorskills.co) - Marketplace for AI skills (SKILL.md format) for content creators covering YouTube scripting, sponsorship analysis, content repurposing, and audience growth.

### Translation & Localization

- [DeepL](https://www.deepl.com/translator) - Neural translation.
- [Google Translate](https://translate.google.com/) - Free multilingual translation.
- [Microsoft Translator](https://www.microsoft.com/en-us/translator/) - Real-time translation.
- [Linguee](https://www.linguee.com/) - Dictionary with translation examples.
- [Reverso](https://www.reverso.net/) - Translation with context examples.
- [MangaTranslate](https://www.mangatranslate.com/) - Web and API platform that translates text in manga and comic images using OCR, automated typesetting, and an editor.

## Data Science & Analytics

Machine learning platforms, analytics, visualization, and data-focused research tools.

### Machine Learning Platforms

- [DataRobot](https://www.datarobot.com/) - Machine learning platform with automated model development and deployment.
- [H2O.ai](https://www.h2o.ai/) - Open-source ML and AI platform with h2oGPT and Document AI.
- [AutoML by Google Cloud](https://cloud.google.com/automl/) - Machine learning automation suite within Google Cloud.
- [Amazon SageMaker](https://aws.amazon.com/sagemaker/) - AWS ML platform with Canvas no-code ML and HyperPod.
- [Databricks](https://databricks.com/) - Unified analytics platform with LakehouseIQ and Mosaic AI.
- [Dataiku](https://www.dataiku.com/) - Data science platform with AI agents and LLM Mesh.
- [Auto-Sklearn](https://automl.github.io/auto-sklearn/) - Open-source AutoML with ensemble learning.

### Data Analysis & Visualization

- [Tableau](https://www.tableau.com/) - Data visualization with Einstein AI and Tableau Pulse for insights.
- [Microsoft Power BI](https://powerbi.microsoft.com/) - Business analytics with Copilot AI, natural language Q&A.
- [ThoughtSpot](https://www.thoughtspot.com/) - Search-driven analytics with ThoughtSpot Sage AI assistant.
- [Looker Studio](https://lookerstudio.google.com/) - Google's data visualization with Gemini AI integration.
- [Powerdrill Bloom](https://powerdrill.ai/) - AI-powered data analysis and visualization with natural language queries.
- [Plotly](https://plotly.com/) - Interactive data visualization with Dash AI for Python apps.
- [Observable](https://observablehq.com/) - Collaborative data visualization with AI-assisted coding.
- [Grafana](https://grafana.com/) - Monitoring and observability with AI-powered alerting.
- [Hex](https://hex.tech/) - Collaborative data workspace with AI for SQL and Python.
- [Sisense](https://www.sisense.com/) - AI-driven analytics with Sisense Fusion for embedded BI.
- [Domo](https://www.domo.com/) - End-to-end AI platform with Domo.AI and magic ETL.
- [Qlik Predict](https://www.qlik.com/) - No-code predictive analytics with AutoML for business users.
- [Mode](https://mode.com/) - Collaborative analytics with SQL, Python, and R.
- [Deepnote](https://deepnote.com/) - Collaborative data science notebooks with AI assistance.

### Research Tools

- [Jupyter Notebook](https://jupyter.org/) - Interactive computing environment.
- [Google Colab](https://colab.research.google.com/) - Free cloud-based notebooks.
- [Kaggle](https://www.kaggle.com/) - Data science competition platform.
- [Pulse](https://pulsecorp.co) - AI-moderated customer interviews for market research.

## Natural Language Processing

Libraries, APIs, and services for language understanding and text processing.

### NLP Libraries & Tools

- [Transformers by Hugging Face](https://huggingface.co/transformers/) - NLP with pretrained models.
- [spaCy](https://spacy.io/) - NLP library.
- [NLTK](https://www.nltk.org/) - Natural Language Toolkit for education and research.
- [Kairntech](https://kairntech.com/) - Enterprise-grade NLP with on-premise deployment.
- [TextBlob](https://textblob.readthedocs.io/) - Simple NLP library for beginners.
- [Gensim](https://radimrehurek.com/gensim/) - High-speed topic modeling and document similarity.
- [OpenNLP](https://opennlp.apache.org/) - Apache's NLP toolkit.
- [Stanford CoreNLP](https://stanfordnlp.github.io/CoreNLP/) - NLP tools from Stanford.

### NLP APIs & Services

- [Google Cloud Natural Language](https://cloud.google.com/natural-language/) - NLP API by Google.
- [Amazon Comprehend](https://aws.amazon.com/comprehend/) - AWS NLP service.
- [IBM Watson Natural Language Understanding](https://www.ibm.com/cloud/watson-natural-language-understanding) - IBM's NLP service.

## Computer Vision

Image recognition, visual analysis, and specialized computer-vision applications.

### Image Recognition & Analysis

- [Roboflow](https://roboflow.com/) - Computer vision platform.
- [Google Cloud Vision](https://cloud.google.com/vision/) - Image analysis API.
- [Amazon Rekognition](https://aws.amazon.com/rekognition/) - AWS image analysis with face, text, and scene detection.
- [Averroes.ai](https://averroes.ai/) - Production-ready visual inspection for manufacturing and quality control.
- [Nanonets](https://nanonets.com/) - Document AI with OCR, invoice processing, and automation.
- [OpenCV](https://opencv.org/) - Open-source computer vision library.
- [Landing AI](https://landing.ai/) - Andrew Ng's computer vision platform for manufacturing.
- [ScanRead.ai](https://scanread.ai) - Free OCR for images, PDFs, screenshots, and handwriting in 100+ languages with PP-OCRv5.

### Specialized Vision Tools

- [Ultralytics YOLO](https://github.com/ultralytics/ultralytics) - Real-time object detection, segmentation, and classification framework.
- [Darknet YOLO](https://pjreddie.com/darknet/yolo/) - Original open-source Darknet neural network framework for real-time object detection.
- [Detectron2](https://github.com/facebookresearch/detectron2) - Facebook's detection framework.
- [MediaPipe](https://mediapipe.dev/) - Google's ML framework for live perception.
- [Face++](https://www.faceplusplus.com/) - Face recognition platform.

## Audio & Music

Music generation, voice, speech, transcription, and audio-production tools.

- [Vocal Separator](https://vocalseparator.com/) - Separates vocals and instruments into WAV stems, with loops, tempo and pitch controls for music practice.

### Music Generation & Composition

- [Suno](https://suno.ai/) - AI music generator.
- [Udio](https://udio.com/) - AI music with vocal control.
- [AIVA](https://www.aiva.ai/) - AI music composition for 250+ styles with emotional intelligence.
- [Soundraw](https://soundraw.io/) - Customizable AI music generator with genre mixing and stems.
- [Beatoven.ai](https://www.beatoven.ai/) - AI music for content creators with multimodal prompts and mood detection.
- [Mubert](https://mubert.com/) - AI-generated royalty-free music streaming and creation.
- [Riffusion](https://www.riffusion.com/) - AI music generation with text-to-music, audio extension, and remixing.
- [Boomy](https://boomy.com/) - Create and monetize AI-generated music with one-click distribution.
- [Loudly](https://www.loudly.com/) - AI music for video content with adaptive soundtracks.
- [voicetoinstrument.com](https://voicetoinstrument.com) - Convert voice to instrument tracks using AI for music production and audio content creation.
- [Suede](https://suedeai.ai/) - AI music and video generation with automatic on-chain ownership and licensing/royalty routing.

### Voice & Speech

- [ElevenLabs](https://elevenlabs.io/) - Voice synthesis platform.
- [Murf AI](https://murf.ai/) - AI voice generator.
- [Descript](https://www.descript.com/) - Audio/video editing with AI transcription, Overdub voice cloning, and filler word removal.
- [Otter.ai](https://otter.ai/) - AI meeting notes and transcription with live collaboration and automated summaries.
- [Fireflies.ai](https://fireflies.ai/) - AI meeting assistant with transcription, analytics, and CRM integration.
- [Grain](https://grain.com/) - AI meeting recorder with highlight clips and team knowledge base.
- [Jamie](https://meetjamie.ai/) - Bot-free meeting transcription with smart summaries for all platforms.
- [tl;dv](https://tldv.io/) - AI meeting recorder with timestamped transcriptions for Zoom, Meet, and Teams.
- [Supernormal](https://supernormal.com/) - AI meeting notes with automated action items and integrations.
- [Rev](https://www.rev.com/) - Transcription and human review option.
- [Whisper](https://openai.com/research/whisper) - OpenAI's open-source speech recognition with 100+ language support.
- [Assembly AI](https://www.assemblyai.com/) - Speech-to-text API with speaker diarization and content moderation.
- [HappyScribe](https://www.happyscribe.com/) - AI transcription with 120+ languages and subtitle export.
- [Resemble AI](https://www.resemble.ai/) - AI voice cloning with real-time synthesis and emotion control.
- [Krisp](https://krisp.ai/) - AI-powered noise cancellation and meeting transcription.
- [Audio Cutter AI](https://audiocutter.ai/) - Browser-based AI audio editor that cuts, trims, and splits recordings using natural-language prompts and topic search.
- [Transcribe Video: To The Text](https://video2text.ttt.so/) - iPhone app that transcribes video and audio files, YouTube links, and live voice into text with speaker labels, summaries, and TXT/DOCX export.
- [Voqusa](https://www.voqusa.com/en/free/instagram-transcript) - Web tool that turns Instagram, TikTok and YouTube videos into text transcripts; requires a free signup with 5 free credits.

## Video & Media

Video generation, editing, enhancement, effects, and media-production tools.

### Video Creation & Editing

- [Sora](https://openai.com/sora) - OpenAI's video & audio generation with synchronized dialogue, iOS app.
- [Google Veo](https://deepmind.google/technologies/veo/) - Video model with Ingredients-to-Video, native audio.
- [Runway](https://runwayml.com/) - Video generation model with accurate motion and physics representation.
- [Kling AI](https://kling.ai/) - Video generation with audio, dialogue, avatars, and editing features.
- [MiniMax Hailuo](https://hailuo.ai/) - Video generation with improved motion.
- [Pika](https://pika.art/) - Video generator with scene integration.
- [Luma Ray](https://lumalabs.ai/) - AI video generation with dynamic compositions.
- [Haiper AI](https://haiper.ai/) - AI video generation platform with creative tools.
- [Pyramidal Flow](https://pyramid-flow.github.io/) - Open-source AI video generation model.
- [Amazon Nova Reel](https://aws.amazon.com/ai/generative-ai/) - Enterprise-grade AI video with IP indemnification.
- [OpenArt](https://openart.ai/) - All-in-one AI image and video platform with multiple models.
- [Synthesia](https://www.synthesia.io/) - AI avatar video generation for business.
- [HeyGen](https://www.heygen.com/) - AI video generator with hyper-avatars.
- [Pictory](https://pictory.ai/) - Text-to-video creation for content creators.
- [Lumen5](https://lumen5.com/) - Video creation from text for social media.
- [InVideo AI](https://invideo.io/) - AI-powered video creation with templates.
- [Fliki](https://fliki.ai/) - Text-to-video with AI voices and avatars.
- [Steve AI](https://www.steve.ai/) - Animated video creation.
- [Visla](https://www.visla.us/) - AI video storytelling platform.
- [MaxVideoAI](https://maxvideoai.com) - Pay-as-you-go AI video generation with model comparison and MCP workflows.
- [ZOOOP](https://zooop.ai) - AI-native filmmaking workstation for image, video, audio, and lip-sync generation.
- [YumCut](https://yumcut.com/) - Self-hosted AI workflow for generating finished vertical videos, with a user automation API.
- [Ideoy](https://ideoy.ai/) - AI meme video generator that remakes this week's memes with one selfie.
- [IntroVideo](https://introvideo.io/) - AI logo intro generator that turns a logo into an 8-second cinematic intro video in 16:9 or 9:16.
- [Visual Maker AI](https://visualmakerai.com/) - Web workspace for generating images, turning photos into short videos, and breaking scripts into scenes and clips with models such as Veo, Seedance, and Kling.
- [Wan 3.5](https://wan35.app/) - Browser-based AI video generator for text-to-video and image-to-video creation.
- [Wedding AI](https://weddingai.studio/) - AI wedding invitation video maker that turns templates, names, and photos into an HD MP4.
- [AI Crying Effect](https://aicryingeffect.app/) - Turns one adult portrait into a short AI crying-effect video, ordered by email without an account.
- [AlphaDrama](https://www.getalphadrama.com/) - Generates vertical video episodes with reusable characters and creates video ads from product photos.
- [ClipReap](https://freeaiclipper.com/) - Browser-based AI video clipper for turning YouTube videos, Twitch VODs, and podcasts into captioned 9:16 vertical clips, with full-frame layout options to keep slides or gameplay visible.
- [Clout](https://www.tryclout.ai/) - Browser-based AI creative studio for building consistent characters, generating images and videos, and faceless clips.
- [Cutora AI](https://usecutora.com/) - AI video editor for talking-head videos that cuts pauses, false starts, and retakes, cleans audio, corrects color, and adds captions, zooms, and on-screen text on an editable timeline.
- [cv.cm/v](https://cv.cm/en/v/) - Free in-browser AI photo to video: on-device depth estimation turns one image into a 3D camera-move MP4, nothing uploaded. The same site also has local AI image and music generators.
- [Effect Video](https://effect.video/) - AI photo-to-video tool with viral effect templates for short vertical clips.
- [HoneyVid](https://honeyvid.ai/) - Puts a person, pet or character from one photo into a trending video, or generates videos and images with Kling, Veo and Seedance.
- [HyperFrames Studio](https://hyperframes.studio/) - HeyGen's AI video editor that edits uploaded clips from text instructions in the browser or desktop app, adding captions, transcript-based cuts, titles and motion graphics.
- [Karaoke Captions](https://karaokecaptions.com/) - Generates editable word-by-word video captions in the browser using local speech recognition with MP4 and SRT export.
- [Magic Hour](https://magichour.ai/) - AI video creation and editing with text-to-video, image-to-video, face swap, lip sync, and animation tools.
- [OrkasVideoStudio](https://github.com/Orkas-AI/Orkas-VideoStudio) - Open-source local-first CLI and MCP toolkit for composing, inspecting, and rendering video timelines from JSON plans.
- [PawMambo](https://pawmambo.com/) - Turns a dog photo and dance-reference video into a short AI dance clip. New accounts get a one-time trial of 20 credits; further use requires paid credits.
- [Pixwit](https://pixwit.ai/) - All-in-one AI creative platform for generating images, videos, and music from text or image prompts.
- [Seedance Now](https://seedancenow.com/) - Independent browser-based studio for text-to-video and image-to-video with models such as Seedance 2.5, Kling 4.0, and Wan 3.0.
- [shortshort](https://www.shortshort.io/) - Turns one long video (talk, podcast, course) into vertical 9:16 shorts with word-by-word captions.
- [Unsora](https://tryunsora.com/) - Open-source app, API and MCP server that generates images, video, voiceovers, music and clips and schedules them to social accounts.
- [VideoText](https://videotext.io) - Subtitle and transcript tools: Make Client Ready format compliance checks, subtitle fixing, video-to-SRT/VTT, translation, video compression and voice recording.
- [Vidney](https://vidney.ai/) - Browser workspace for generating AI videos and images from text or reference images across multiple models.
- [VoxSail](https://voxsail.com/en/) - Browser workspace for translating video and audio, editing subtitles, AI dubbing, and exporting localized media.

### Video Enhancement & Effects

- [DaVinci Resolve](https://www.blackmagicdesign.com/products/davinciresolve/) - Video editing with AI features.

## Code Generation & Development

Coding assistants, developer tools, code analysis, and software-engineering automation.

### AI Coding Assistants

- [GitHub Copilot](https://github.com/features/copilot) - AI pair programmer with coding agent, plan mode, and multi-file editing.
- [Cursor](https://cursor.sh/) - Code editor with native AI features including voice and background coding.
- [Windsurf](https://windsurf.com/) - Codeium's AI coding assistant with Cascade agent and deep codebase understanding.
- [Augment Code](https://augmentcode.com/) - AI coding platform.
- [Qodo](https://www.qodo.ai/) - AI coding platform for code quality, testing, and review (formerly Codium).
- [Zed](https://zed.dev/) - AI code editor with collaborative features and Rust foundation.
- [Tabnine](https://docs.tabnine.com/main) - AI code completion for 80+ IDEs with enterprise security.
- [Amazon CodeWhisperer](https://aws.amazon.com/codewhisperer/) - AI coding companion with security scanning by AWS.
- [Jules](https://labs.google/jules) - Google's AI coding agent for automated development and bug fixes.
- [Claude Code](https://anthropic.com/claude-code) - Anthropic's AI coding tool with plan mode, desktop app, and agentic workflows.
- [Gemini Code Assist](https://cloud.google.com/gemini/docs/codeassist) - AI coding assistant.
- [Replit Ghostwriter](https://replit.com/site/ghostwriter) - AI coding in the browser with deployment.
- [Codeium](https://codeium.com/) - AI code acceleration tool.
- [Continue.dev](https://continue.dev/) - Open-source AI coding assistant for VS Code & JetBrains with custom models.
- [Aider](https://aider.chat/) - Open-source AI pair programmer for terminal with Git integration.
- [CodeT5](https://github.com/salesforce/CodeT5) - Open-source code generation by Salesforce.
- [md²](https://github.com/jan-bogaerts/md2) - Open-source desktop workspace for managing Codex and Claude Code tasks through local Markdown cards, isolated Git worktrees, multi-account switching, usage statistics, and editable diagrams for round-tripping between code and visual models.
- [Orbi](https://orbi.build/) - Open-source GitHub coding agent that turns issues labeled ai-ready into independently reviewed, CI-checked, merged pull requests. Free tier: first 3 merged pull requests free, no credit card required.
- [YYLO](https://github.com/yylo-dev/yylo) - Open-source CLI that orchestrates AI coding agents with Kanban task boards, Git worktree workflows, and merge automation.

### Development Tools

- [Vercel v0](https://v0.dev/) - AI-powered React component generator with shadcn/ui integration.
- [Bolt.new](https://bolt.new/) - Full-stack web development with AI in browser-based environment.
- [Tessl](https://www.tessl.io/) - Spec-driven development framework for AI-native coding with natural language specs.
- [Lovable](https://lovable.ai/) - AI-powered app builder for rapid full-stack development.
- [Supabase AI](https://supabase.com/) - Backend platform with AI-assisted SQL and database features.
- [Railway](https://railway.app/) - Infrastructure platform with AI deployment assistance.
- [Builder.io](https://www.builder.io/) - Visual development platform with AI component generation.
- [Anima](https://www.animaapp.com/) - Design to code conversion for React, Vue, and HTML.
- [Replit](https://replit.com/) - Cloud-based IDE with AI coding and instant deployment.
- [Deno Deploy](https://deno.com/deploy) - Edge deployment with AI-assisted development.
- [agent-qa](https://github.com/vostride/agent-qa) - Self-improving natural-language web, Android and iOS testing with advanced memidex memory, a CLI, dashboard and MCP tools.
- [BrewPage](https://brewpage.app/) - Hosting for AI agents that publishes generated HTML pages, Markdown, static sites, files and JSON to temporary HTTPS links through an API, an MCP server or a GitHub Action, with no signup or API key.
- [Byheart](https://github.com/pzzaworks/byheart) - Tells code a coding agent looked up from code it wrote from memory, and checks the remembered imports against the installed packages.
- [Codex Lookout](https://github.com/makorise/codex-local-hub) - Local-first macOS companion for monitoring and steering Codex Desktop tasks from a phone browser.
- [codex-profiles](https://github.com/Ducksss/codex-profiles) - CLI tool for launching OpenAI Codex CLI and ChatGPT Desktop with isolated CODEX\_HOME profiles and local state.
- [fix-this-page](https://github.com/Leonard-IT/fix-this-page) - Embeddable feedback overlay that lets people comment on and edit elements of a website and exports the requested changes as a prompt for AI coding agents.
- [Oh My Hermes](https://github.com/rlaope/oh-my-hermes) - Open-source workflow harness and plugin for Hermes Agent with specialist skills, project memory, and model routing.
- [Trodden](https://github.com/pzzaworks/trodden) - Reads coding agent session logs, finds the files agents looked for and never found, and writes signs to the real ones for the next session.
- [Unsaid](https://github.com/pzzaworks/unsaid) - Gives one prompt to several coding agents, or to one agent several times, and lists the decisions the prompt left open.

### Code Analysis & Review

- [CodeGuru](https://aws.amazon.com/codeguru/) - AWS code review service.
- [DeepCode](https://www.deepcode.ai/) - AI-powered code review.
- [SonarQube](https://www.sonarqube.org/) - Code quality analysis.
- [Ponder](https://github.com/Quinnod345/ponder) - Zero-dependency cognitive verification CLI and agent skill that enforces an 8-stage deliberation protocol and a mathematical convergence gate for code reviews.

## AI Search & Research

AI search engines, research assistants, knowledge discovery, and evidence-gathering tools.

### AI-Powered Search Engines

- [Perplexity AI](https://www.perplexity.ai/) - AI search engine with browser and web search features.
- [Perplexity Comet](https://www.perplexity.ai/comet) - AI-powered browser with search features.
- [ChatGPT Search](https://help.openai.com/en/articles/9237897-searching-the-web-with-chatgpt) - OpenAI's real-time web search with citations and shopping.
- [Google AI Overview](https://ai.google/) - AI-enhanced search feature.
- [Genspark](https://genspark.ai/) - AI search engine with multi-agent architecture and Sparkpages.
- [You.com](https://you.com/) - AI search with personalization, privacy focus, and custom AI modes.
- [Kagi](https://kagi.com/) - AI search engine.
- [Bing Chat](https://www.microsoft.com/en-us/edge/features/bing-chat) - Microsoft's AI-powered search with Copilot integration.
- [Brave Search](https://search.brave.com/) - Independent search with AI Summarizer and privacy focus.
- [Arc Search](https://arc.net/search) - AI-powered mobile search browser with Browse for Me feature.
- [Exa](https://exa.ai/) - Neural search API for finding similar content and semantic search.
- [Keenable](https://keenable.ai/) - Web search and page-fetch API for AI agents that returns clean markdown, with Python and TypeScript SDKs, a CLI and a hosted MCP server.

### Research & Knowledge Tools

- [Semantic Scholar](https://www.semanticscholar.org/) - AI-powered academic research tool.
- [Elicit](https://elicit.org/) - AI research assistant for literature review.
- [NotebookLM](https://notebooklm.google/) - Google's AI research and note-taking assistant.
- [Deep Research](https://openai.com/index/introducing-deep-research/) - OpenAI research agent for multi-step web research with cited reports.
- [ResearchGate](https://www.researchgate.net/) - Scientific network with AI features.
- [Consensus](https://consensus.app/) - AI-powered research engine for scientific papers.
- [Scite](https://scite.ai/) - Smart citations for research validation.
- [Connected Papers](https://www.connectedpapers.com/) - Visual academic paper exploration.
- [CiteMe](https://citeme.app/) - AI-powered academic citation generator that searches 11+ scholarly databases and formats references in 40+ citation styles.
- [AIToolIndex](https://aitoolindex.io/) - Searchable directory for comparing AI tools by use case, pricing, and workflow fit.
- [AITrustList](https://aitrustlist.com/) - Ranks AI tools by estimated monthly visits and traffic growth, with editorial reviews.
- [Arcmira: YouTube Transcript Search](https://arcmira.com) - Search YouTube transcripts for timestamped quotes, speaker appearances, sponsors and recommendations through an app, API and MCP connection.
- [DisconfirmAI](https://disconfirmai.com/en) - Investment research site that helps you look for evidence against your thesis, with daily reading from public sources, research on filings and data, and a radar that checks for changes against conditions you set.
- [EarlyLore](https://earlylore.com/) - Helps founders evaluate product ideas by comparing competitors and assessing demand.
- [FalcoScan](https://falcoscan.com/) - AI market intelligence directory tracking 8,000+ AI products across 30 markets with rankings and an AI Graveyard.
- [LibreAI](https://libreaihub.vercel.app) - A directory of open-source AI projects organized into categories, with README-derived installation guides.
- [Nujan](https://nujan.app/) - Dual-pane scientific paper reader with Socratic AI coaching, formula breakdowns, and multi-paper literature synthesis.
- [RankedAITool](https://rankedaitool.com/) - Compares AI tools by starting price and reports hands-on tests of free tiers.
- [Slashspace](https://www.slashspace.ai/) - Local-first desktop AI canvas for research with branching chats, source context and side-by-side model comparison.
- [Scientific Figure](https://scientificfigure.com/) - Draws scientific illustrations, graphical abstracts, data plots, and conference posters from a text prompt, sketch, or paper PDF, with SVG and PPTX export at journal column widths.

## Large Language Models

General-purpose models, open models, and frameworks used to build with LLMs.

### General Purpose LLMs

- [Claude](https://anthropic.com/claude) - Anthropic's model family for coding, agents, and reasoning.
- [Gemini](https://deepmind.google/gemini/) - Google's multimodal model with Deep Think mode.
- [Grok](https://x.ai/) - xAI's flagship models with Think mode, DeepSearch, and image generation.

### Open Source LLMs

- [Mistral](https://mistral.ai/) - Open-source models: 675B MoE Large, small multimodal Ministral, Apache 2.0.
- [DeepSeek](https://deepseek.com/) - Open-source reasoning models, MoE architecture.
- [LLaMA](https://ai.meta.com/llama/) - Meta's MoE models: 109B Scout (10M ctx), 400B Maverick multimodal.
- [Qwen](https://qwenlm.github.io/) - Alibaba's trillion-parameter hybrid with vision-language support.
- [GLM](https://github.com/THUDM/GLM-4) - Zhipu's 130B model with MIT license.
- [Kimi](https://moonshot.cn/) - Moonshot AI's Chinese LLM with open research.
- [Gemma](https://ai.google.dev/gemma) - Google's lightweight open model with Gemma license.
- [Falcon](https://falconllm.tii.ae/) - Open-source LLM by TII with improved performance.

### LLM Tools & Frameworks

- [LangChain](https://langchain.com/) - Framework for building LLM applications with chains, agents, and memory.
- [LlamaIndex](https://www.llamaindex.ai/) - Data framework for LLM applications with RAG and data connectors.
- [Haystack](https://haystack.deepset.ai/) - NLP framework for building search systems and RAG pipelines.
- [Hugging Face](https://huggingface.co/) - ML model hub with models, datasets, and Inference Endpoints.
- [OpenRouter](https://openrouter.ai/) - Unified API for 100+ LLMs with cost optimization and fallbacks.
- [Straitly](https://straitly.ai/) - OpenAI-compatible AI gateway that reaches models from multiple providers, including Claude, GPT, Gemini, Grok and DeepSeek, through one API key.
- [APIClaw](https://apiclaw.biz) - Flat-rate OpenAI-compatible AI API (Claude, GPT, Kimi, Qwen, DeepSeek, GLM), $19–$129/mo, 50 free trial.
- [Poe](https://poe.com/) - Platform for accessing multiple AI chatbots with custom bots.
- [Together AI](https://together.ai/) - Inference and fine-tuning platform for open-source LLMs.
- [Replicate](https://replicate.com/) - Run open-source models in the cloud with simple API.
- [Ollama](https://ollama.ai/) - Run LLMs locally with simple CLI and model library.
- [LM Studio](https://lmstudio.ai/) - Desktop app for running local LLMs with chat UI.
- [vLLM](https://vllm.ai/) - High-throughput LLM serving with PagedAttention.
- [Anyscale](https://www.anyscale.com/) - Scalable LLM deployment with Ray framework.
- [Future AGI](https://github.com/future-agi/future-agi) - Open-source self-hostable end-to-end agent engineering and optimization platform unifying tracing, evaluation, simulation, datasets, gateway, and guardrails in one feedback loop.
- [ModelVRAM](https://modelvram.com/) - Browser-based calculator that estimates the GPU memory an LLM needs for inference or fine-tuning (weights, KV cache and overhead) from the model's Hugging Face config, and lists the GPUs and Macs that fit.
- [Kunavo](https://kunavo.com) - AI API gateway with shared-balance key groups, monthly key limits and per-key usage reporting.
- [ModelRush](https://modelrush.ai/) - Unified OpenAI-compatible API gateway and browser playground for text, image, video, and voice models.
- [MartLLM](https://martllm.com/) - Prepaid API with OpenAI- and Anthropic-compatible endpoints on one key for GPT, Claude, Gemini, DeepSeek and other text models plus image, video, music and speech models, each request billed at what its provider charged.

## Research & Education

Educational assistants, learning tools, academic research, and research platforms.

- [Whiteboard AI Tutor](https://github.com/molly554/whiteboard-ai-tutor) - Open-source animated whiteboard lesson playback and a maintainer-published model benchmark; new lessons require user-provided API keys.

### Educational AI Tools

- [Khan Academy](https://www.khanacademy.org/) - Educational platform with Khanmigo AI tutor powered by GPT-4.
- [Coursera](https://www.coursera.org/) - Online courses with AI recommendations and career coaching.
- [Duolingo](https://www.duolingo.com/) - Language learning with Duolingo Max AI features and roleplay.
- [Socratic by Google](https://socratic.org/) - AI homework helper with step-by-step explanations.
- [Photomath](https://photomath.com/) - Math problem solver with camera scanning and explanations.
- [Quizlet](https://quizlet.com/) - AI-powered flashcards and study tools with Q-Chat tutor.
- [Brainly](https://brainly.com/) - Homework help with AI explanations and expert answers.
- [Synthesis](https://www.synthesis.com/) - AI math tutoring for kids with problem-solving focus.
- [Cognii](https://www.cognii.com/) - AI tutoring with natural language assessment.
- [Carnegie Learning](https://www.carnegielearning.com/) - AI-powered math and literacy solutions for schools.
- [CitePod](https://citepod.com/) - Turns study notes into an AI-generated study podcast with transcript, topic coverage, and recall questions.
- [Elispeak](https://app.elispeak.com/) - AI English speaking coach for live voice conversations on everyday, work, travel, and IELTS/TOEFL topics.
- [IELTS Writing Practice](https://ieltswritingpractice.app/) - Free IELTS question bank and timed practice, with paid AI scores and writing feedback.
- [StudyArena](https://studyarena.com) - Lets students compare three AI answers, vote, and reveal the models for free.
- [Watch YouTube Highlights](https://funcove.dev/watchhighlights/) - Browser extension that selects and plays key passages from captioned YouTube videos with summaries and follow-up Q&A.

### Research Platforms

- [Papers with Code](https://paperswithcode.com/) - ML research papers and code.
- [arXiv](https://arxiv.org/) - Open-access research archive.
- [Google Scholar](https://scholar.google.com/) - Academic search engine.

## Business & Marketing

Marketing, sales, e-commerce, retail, career, and job-search tools.

### Marketing & Sales

- [HubSpot AI](https://www.hubspot.com/) - CRM with AI Breeze for content, chatbots, and predictive lead scoring.
- [Meta Business AI](https://www.meta.com/) - AI assistant for ads, WhatsApp, and Messenger with campaign automation.
- [Gong](https://www.gong.io/) - Revenue intelligence platform with AI call analysis and deal insights.
- [Clari](https://www.clari.com/) - Revenue platform with AI forecasting and pipeline management.
- [Outreach](https://www.outreach.io/) - Sales engagement platform with AI-powered sequences.
- [Apollo.io](https://www.apollo.io/) - Sales intelligence with AI prospecting and engagement.
- [Pardot](https://www.pardot.com/) - B2B marketing automation with Einstein AI insights.
- [Drift](https://www.drift.com/) - Conversational marketing platform with AI chatbots.
- [Lavender](https://www.lavender.ai/) - AI email coach for sales with real-time suggestions.
- [Seamless.ai](https://seamless.ai/) - AI-powered B2B lead generation and prospecting.
- [LogNorm](https://lognorm.com/) - SEO and AI-visibility platform that hands a ranked growth backlog to AI agents over MCP.
- [TeleTraff](https://teletraff.com/en) - Browser-based panel for Telegram promotion and advertising that writes AI comments on channel posts, invites audiences, sends DM campaigns, and lets AI handle dialogs with leads.
- [BulkPublish](https://www.bulkpublish.com/) - AI-agent API and MCP server for multi-platform social publishing.
- [Revenue Scout](https://revenuescout.ai/) - Social media lead discovery tool that finds buying-intent posts across seven platforms and drafts replies for review.
- [SocialEcho](https://www.socialecho.cn/) - AI social media workspace for multi-platform publishing, comment and DM automation, social listening, and analytics.
- [CrakSEO Search Console MCP](https://docs.crakseo.com/mcp-servers/search-console) - Free remote MCP access for AI assistants to query owned-site Google Search Console and Bing Webmaster data; authentication required.
- [Vaneform](https://vaneform.com/) - Free website traffic checker with monthly visits, trends, sources, growth leaderboards, and a hosted MCP for AI assistants.

### E-commerce & Retail

- [Dynamic Yield](https://www.dynamicyield.com/) - Personalization platform.
- [Yotpo](https://www.yotpo.com/) - Customer reviews and loyalty.
- [Klevu](https://www.klevu.com/) - AI-powered site search.
- [Searchspring](https://searchspring.com/) - E-commerce search and merchandising.
- [Photta](https://www.photta.app/) - AI product photography studio and embedded e-commerce virtual try-on widget that turns single garment, jewelry, or eyewear photos into on-model lookbooks, 3D ghost mannequins, and live customer try-on experiences.

### Career & Job Search

- [JobMirror](https://jobmirror.app) - AI career toolkit that provides resume review, job fit analysis, and document generation.
- [Jobscan](https://www.jobscan.co/) - Resume and LinkedIn optimization with ATS keyword matching.
- [Resume Worded](https://resumeworded.com/) - AI resume and LinkedIn feedback with score and targeted advice.
- [Kickresume](https://www.kickresume.com/) - AI resume builder with templates and job matching.
- [ATS Checker](https://atschecker.app/) - AI resume checker that inspects ATS parsing, compares resumes against job descriptions, and suggests targeted edits.
- [CareerBoom](https://careerboom.ai/) - Matches job seekers with openings, tailors resumes and cover letters, and tracks applications.
- [JobEmerge](https://www.jobemerge.work/) - An AI career copilot with a job-fit test, a 19-language resume translator and a simple Markdown resume editor.
- [NeverApply](https://neverapply.co/) - AI job-search agent that matches roles, tailors resumes, and submits approved applications with an MCP server.

## Gaming & Entertainment

Game-development tools and AI applications for entertainment and interactive media.

### Game Development

- [Unity AI](https://unity.com/products/ai) - Contextual AI assistance, Muse behaviors, and asset generation.
- [Promethean AI](https://www.prometheanai.com/) - AI assistant for 3D environment creation and level design.
- [Inworld AI](https://www.inworld.ai/) - AI characters for games with Microsoft Xbox partnership and emotional intelligence.
- [Convai](https://convai.com/) - Conversational AI for games with voice and animation sync.
- [NVIDIA ACE](https://www.nvidia.com/en-us/ai/) - AI-driven digital humans with speech, animation, and lip sync.
- [Roblox Cube](https://www.roblox.com/) - Generative AI tool for Roblox game creation with natural language.
- [Scenario](https://www.scenario.gg/) - AI-generated game assets with consistent art styles.
- [Ludo.ai](https://ludo.ai/) - AI game design research and ideation platform.
- [Latitude AI](https://latitude.io/) - AI storytelling and game experiences platform.
- [RespawnStack](https://respawnstack.com) - Directory of AI tools for game developers.
- [ThreeNative Studio](https://threenative.com/studio/) - Chat with an AI agent to build a 3D Three.js game, with a live playable preview and TypeScript source export.

### Entertainment & Media

- [Character.AI](https://beta.character.ai/) - Create and chat with AI characters and companions.
- [Replika](https://replika.ai/) - AI companion and mental wellness chatbot.
- [AI Dungeon](https://aidungeon.io/) - AI-powered text adventure and storytelling.
- [NovelAI](https://novelai.net/) - AI storytelling and image generation platform.
- [Chai](https://chai.ml/) - Platform for chatting with AI personalities.
- [Kissable](https://kissable.app/) - AI companion with persistent memory, photo and video generation, community scenarios, and emotional voice.

## No-Code/Low-Code AI

AI application builders, chatbot builders, and tools for creating without traditional coding.

### AI App Builders

- [Zapier](https://zapier.com/) - Automation platform with AI agents, chatbots, and app integrations.
- [Make (Integromat)](https://www.make.com/) - Visual automation platform with AI workflows and 2000+ apps.
- [OutSystems Agent Workbench](https://www.outsystems.com/) - Low-code platform for building AI agents.
- [Base44](https://base44.com/) - AI app builder with natural language development.
- [Microsoft Power Platform](https://powerplatform.microsoft.com/) - Low-code development platform with Copilot AI.
- [Google AppSheet](https://www.appsheet.com/) - No-code app development platform.
- [Bubble](https://bubble.io/) - Visual programming platform.
- [Glide](https://www.glideapps.com/) - No-code app builder.
- [Adalo](https://www.adalo.com/) - No-code mobile app builder.
- [FlutterFlow](https://flutterflow.io/) - Visual Flutter app builder.
- [Softr](https://www.softr.io/) - No-code web app builder.
- [Suriya](https://suriya.ai) - AI app builder for Thai small businesses.
- [IdeaMade](https://ideamade.ai/) - Turns natural-language requirements into editable product blueprints to build, preview, revise, and publish web apps.
- [Newly](https://newly.app/) - AI mobile app builder that generates React Native iOS and Android apps with cloud previews and source export.

### Chatbot Builders

- [Lindy.ai](https://lindy.ai/) - No-code AI agent platform for task automation with integrations.
- [Lindy Build](https://lindy.ai/build) - Visual builder for AI agents with workflow automation.
- [Intercom Fin](https://www.intercom.com/) - AI support agent that learns from help centers.
- [Tidio](https://tidio.com/) - AI chatbot with Lyro agent for e-commerce support and live chat.
- [Voiceflow](https://www.voiceflow.com/) - Conversation design platform for AI assistants with team collaboration.
- [Chatfuel](https://chatfuel.com/) - Chatbot platform for marketing automation on WhatsApp and Facebook.
- [ManyChat](https://manychat.com/) - Chat marketing platform for Instagram, WhatsApp, and Messenger.
- [Dialogflow](https://cloud.google.com/dialogflow) - Google's conversational AI platform with integration.
- [Rasa](https://rasa.com/) - Open-source conversational AI framework for enterprise.
- [Botpress](https://botpress.com/) - Open-source chatbot builder with LLM support and visual flows.
- [Chatbase](https://chatbase.co/) - Custom GPT chatbots trained on your data with analytics.
- [Dante AI](https://dante-ai.com/) - AI chatbot builder with knowledge base and multi-platform deployment.
- [Coze](https://www.coze.com/) - ByteDance's AI chatbot platform with plugins and workflows.
- [Asyntai](https://asyntai.com/) - No-code chatbot builder that connects to your business data and integrates with websites and messaging channels.

## AI Safety & Ethics

Safety evaluation, governance, responsible-AI, and risk-management tools.

### AI Safety Tools

- [What-If Tool](https://pair-code.github.io/what-if-tool/) - Google's ML interpretability tool.
- [LIME](https://github.com/marcotcr/lime) - Local interpretable model explanations.
- [SHAP](https://github.com/slundberg/shap) - Explain machine learning models.

### AI Ethics & Governance

- [IBM Watson OpenScale](https://www.ibm.com/cloud/watson-openscale) - AI governance platform.
- [Microsoft Responsible AI](https://www.microsoft.com/en-us/ai/responsible-ai) - AI ethics framework.
- [Google AI Principles](https://ai.google/principles/) - AI ethics guidelines.
- [isGenAI](https://isgenai.com/) - Free checker that reports recorded evidence of AI use in images, text and code, such as C2PA Content Credentials, IPTC AI labels and saved generator prompts, with a keyless REST API and MCP server.
- [TrustHawk](https://trusthawk.ai/) - Free trust ratings for AI companies, scored on safety, transparency, security and privacy from what each company publishes, with a source link behind every score.

## Miscellaneous

Infrastructure, MLOps, automation, and specialized tools that span multiple categories.

### AI Infrastructure & MLOps

- [MLflow](https://mlflow.org/) - Open-source ML lifecycle management with LLMOps features.
- [Kubeflow](https://www.kubeflow.org/) - ML workflows on Kubernetes with pipelines and serving.
- [DVC](https://dvc.org/) - Data version control for ML projects with experiment tracking.
- [Weights & Biases](https://wandb.ai/) - ML experiment tracking with Weave for LLM evaluation.
- [Estuary Flow](https://estuary.dev/) - Real-time data automation platform with low-latency streaming.
- [Informatica](https://www.informatica.com/) - Data integration with AI-powered transformations and CLAIRE.
- [Alteryx](https://www.alteryx.com/) - Data analytics and automation with AI assistant AiDIN.
- [Modal](https://modal.com/) - Serverless cloud for AI with GPU instances and autoscaling.
- [Comet ML](https://www.comet.com/) - ML experiment tracking with model monitoring.
- [ClearML](https://clear.ml/) - Open-source MLOps platform with experiment tracking.
- [BentoML](https://github.com/bentoml/BentoML) - Framework for serving ML models with OpenLLM.

### AI Agents & Automation

- [AutoGPT](https://github.com/Significant-Gravitas/AutoGPT) - Autonomous AI agent for task automation with memory and web access.
- [CrewAI](https://crewai.com/) - Framework for building role-based AI agent teams.
- [AgentGPT](https://agentgpt.reworkd.ai/) - Browser-based autonomous AI agent creation with no setup.
- [AutoGen](https://github.com/microsoft/autogen) - Microsoft's framework for multi-agent AI with parallel execution and event-driven architecture.
- [LangGraph](https://langchain-ai.github.io/langgraph/) - LangChain's framework for production AI agents with checkpointing and persistence.
- [OpenAI Swarm](https://github.com/openai/swarm) - Lightweight multi-agent orchestration by OpenAI.
- [Phidata](https://phidata.com/) - Framework for building AI assistants with memory, knowledge, and tools.
- [LangFlow](https://github.com/logspace-ai/langflow) - Visual framework for building LangChain flows with drag-and-drop.
- [Flowise](https://github.com/FlowiseAI/Flowise) - Drag & drop UI for LangChain applications with 100+ integrations.
- [n8n](https://n8n.io/) - Workflow automation with 400+ AI nodes and integrations.
- [Relevance AI](https://relevanceai.com/) - Build and deploy AI workforce with no-code agents and custom tools.
- [Devin AI](https://cognition.ai/) - Autonomous AI software developer agent for full SDLC.
- [Harvey AI](https://harvey.ai/) - AI agent for automating legal workflows and contract review.
- [Dust](https://dust.tt/) - AI assistant builder for enterprise with custom agents and data sources.

### Specialized AI Applications

- [Tensorflow.js](https://www.tensorflow.org/js) - ML in the browser.
- [Core ML](https://developer.apple.com/documentation/coreml) - Apple's ML framework.
- [ONNX](https://onnx.ai/) - Open neural network exchange.
- [Apache MXNet](https://mxnet.apache.org/) - Deep learning framework.

## Getting Started

Learning resources and practical starting points for working with modern AI tools.

### Learning Resources

- [Fast.ai](https://www.fast.ai/) - Practical deep learning course.
- [Coursera AI Courses](https://www.coursera.org/browse/data-science/machine-learning) - Online AI and ML courses.
- [edX AI Programs](https://www.edx.org/learn/artificial-intelligence) - University-level AI programs.
- [Towards Data Science](https://towardsdatascience.com/) - Medium publication for data science.
- [ML Paper Implementations](https://github.com/lucidrains) - Research paper implementations.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution guidelines. New and updated tools belong in `catalog/tools/`; run `bun run new:tool` to use the interactive tool wizard, or `bun run generate:readme` to regenerate this README and `bun run check:pr` before submitting. CI validates the catalog, tests, typechecks, and builds the project; external link reports assist human review.

**License:** [CC0 1.0 Universal](LICENSE).

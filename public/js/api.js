/**
 * API Client Module
 * Centralizes content fetching, caching, and state synchronization.
 * Supports online Express API mode, local network fallback, and offline file:/// fallback.
 */

(function () {
  'use strict';

  let cachedContent = null;

  // Embedded default content fallback ensuring the portfolio works seamlessly
  // even if opened directly via file:/// without running a local server.
  const DEFAULT_CONTENT = {
  "siteSettings": {
    "name": "Yamini Sahu",
    "title": "Front-End Developer & Designer",
    "tagline": "Crafting clean, accessible, and high-performance digital experiences with pixel perfection and modern web technologies.",
    "logo": {
      "text": "YS",
      "fontFamily": "Poppins, sans-serif",
      "size": 42,
      "fontSize": 17,
      "fontWeight": "700",
      "letterSpacing": 1,
      "color": "",
      "bgColor": "",
      "borderColor": "",
      "borderWidth": 1,
      "borderRadius": 50
    },
    "favicon": "/assets/logo.png",
    "theme": "system",
    "themeDefaults": {
      "defaultTheme": "system",
      "accentColorDark": "#ffffff",
      "accentColorLight": "#5b21b6"
    },
    "accentColors": {
      "dark": "#ffffff",
      "light": "#5b21b6"
    },
    "socialLinks": {
      "github": "https://github.com",
      "linkedin": "https://linkedin.com",
      "instagram": "https://www.instagram.com/yamini.sahuu/",
      "x": "https://x.com/YaminiiSahu"
    },
    "resumeUrl": "https://drive.google.com/file/d/1fuSgjlcZ5kSdXb_IhC-eLFno_hgqY7AG/view?usp=sharing",
    "resumeFileName": "Yamini_Sahu_Resume.pdf",
    "cvFilePath": "/uploads/Yamini_Sahu_Resume.pdf",
    "cvUrl": "https://drive.google.com/file/d/1A8fdxlEqwiD20Y6QT3l-fIFpc7l4HyDT/view?usp=sharing",
    "cvFileName": "Yamini_Sahu_CV.pdf",
    "contactEmail": "yaminisahu1302@gmail.com",
    "contactPhone": "",
    "contactLocation": "Bhilai (Dist: DURG) Chhattisgarh",
    "pageTitles": {
      "home": "Yamini Sahu — Front-End Developer & Designer",
      "services": "Services — Yamini Sahu | Front-End Engineering & UI/UX",
      "about": "About Me — Yamini Sahu | Background & Philosophy",
      "skills": "Skills & Capabilities — Yamini Sahu | Technologies & Tools",
      "projects": "Featured Projects — Yamini Sahu | Portfolio Showcase",
      "contact": "Contact — Let's Talk | Yamini Sahu"
    },
    "metaDescriptions": {
      "home": "Crafting clean, accessible, and high-performance digital experiences with pixel perfection and modern web technologies.",
      "services": "Explore tailored creative and engineering services including UI/UX design, frontend architecture, and design systems.",
      "about": "Learn more about Yamini Sahu's journey, engineering philosophy, approach to digital products, and career timeline.",
      "skills": "A comprehensive overview of frontend proficiencies, design competencies, and development toolkits.",
      "projects": "A curated collection of web applications, design systems, and interaction experiments.",
      "contact": "Get in touch for project inquiries, freelance collaborations, or engineering consultations."
    },
    "logoConfig": {
      "text": "YS",
      "fontFamily": "Poppins, sans-serif",
      "size": 42,
      "fontSize": 17,
      "fontWeight": "700",
      "letterSpacing": 1,
      "color": "",
      "bgColor": "",
      "borderColor": "",
      "borderWidth": 1,
      "borderRadius": 50
    }
  },
  "theme": {
    "defaultTheme": "system",
    "accentColorDark": "#ffffff",
    "accentColorLight": "#5b21b6",
    "fontFamily": "Poppins, sans-serif",
    "cursorGlow": {
      "enabled": true,
      "preset": "MEDIUM",
      "color": "#e7d5ef",
      "size": 250,
      "opacity": 0.45,
      "blur": 35
    },
    "cursorGlowColor": "#e7d5ef",
    "cursorGlowEnabled": true
  },
  "navigation": [
    {
      "id": "home",
      "label": "Home",
      "path": "/",
      "visible": true,
      "visibleInNav": true,
      "order": 1
    },
    {
      "id": "services",
      "label": "Services",
      "path": "/services",
      "visible": true,
      "visibleInNav": true,
      "order": 2
    },
    {
      "id": "about",
      "label": "About",
      "path": "/about",
      "visible": true,
      "visibleInNav": true,
      "order": 3
    },
    {
      "id": "skills",
      "label": "Skills",
      "path": "/skills",
      "visible": true,
      "visibleInNav": true,
      "order": 4
    },
    {
      "id": "projects",
      "label": "Projects",
      "path": "/projects",
      "visible": true,
      "visibleInNav": true,
      "order": 5
    },
    {
      "id": "contact",
      "label": "Contact",
      "path": "/contact",
      "visible": false,
      "visibleInNav": true,
      "order": 6
    }
  ],
  "services": [
    {
      "id": "srv-2",
      "title": "Frontend Development",
      "description": "Building responsive, interactive and visually polished websites with clean, maintainable frontend code.",
      "tags": [
        "HTML/CSS",
        "JavaScript"
      ],
      "deliverables": [
        "Responsive Web Interfaces",
        "Interactive Animations",
        "Cross-Browser Compatibility",
        "Mobile-First Development",
        "Optimized Core Web Vitals"
      ]
    },
    {
      "id": "srv-3",
      "title": "Full-Stack Development",
      "description": "Developing complete web applications with functional frontends, backend APIs and database integration.",
      "tags": [
        "Python",
        "FastAPI"
      ],
      "deliverables": [
        "REST API Integration",
        "Authentication Systems",
        "Database Integration",
        "Admin Dashboards"
      ]
    },
    {
      "id": "srv-1",
      "title": "UI/UX Website Design",
      "description": "Designing clean, modern and user-focused interfaces that turn ideas into engaging digital experiences.",
      "tags": [
        "Figma",
        "UI Design",
        "Prototypin"
      ],
      "deliverables": [
        "Responsive Website Designs",
        "Interactive  UI Components",
        "Wireframes & User Flows",
        "Dark / Light Theme Systems"
      ]
    },
    {
      "id": "srv-4",
      "title": "AI-Powered Applications",
      "description": "Integrating AI into applications to create intelligent, automated and personalized digital experiences.",
      "tags": [
        "Python",
        "LLMs",
        "RAG",
        "AI APIs"
      ],
      "deliverables": [
        "AI Chatbots & Assistants",
        "AI API Integration",
        "RAG-Based Applications",
        "AI Workflow Automation"
      ]
    },
    {
      "id": "srv-1790778740043",
      "title": "Flutter App Development",
      "description": "Building modern cross-platform applications with responsive interfaces and practical application workflows.",
      "tags": [
        "Flutter",
        "Dart",
        "Firebase/API"
      ],
      "deliverables": [
        "Cross-Platform Apps",
        "Responsive App UI",
        "API Integration",
        "Offline-First Features"
      ]
    },
    {
      "id": "srv-1790778842602",
      "title": "MS Office & Productivity",
      "description": "Creating professional documents, presentations and spreadsheets that are organized, visually polished and easy to use.",
      "tags": [
        "MS Word",
        "PowerPoint",
        "Excel"
      ],
      "deliverables": [
        "Professional PowerPoint Presentations",
        "MS Word Documents & Reports",
        "Excel Sheets & Data Organization",
        "Templates & Document Formatting"
      ]
    },
    {
      "id": "srv-1790778996417",
      "title": "Dashboard & CMS Development",
      "description": "Building intuitive dashboards and custom CMS platforms that make it simple to manage content, users and application data.",
      "tags": [
        "React",
        "JavaScript",
        "REST APIs",
        "Database"
      ],
      "deliverables": [
        "Custom Admin Dashboards",
        "Dynamic Content Management",
        "User & Role Management",
        "Data & Analytics Panels"
      ]
    },
    {
      "id": "srv-1790779091739",
      "title": "Graphic Design",
      "description": "Creating clean, engaging visual designs that help brands, products and ideas stand out across digital platforms.",
      "tags": [
        "Canva",
        "Figma",
        "Adobe"
      ],
      "deliverables": [
        "Social Media Graphics",
        "Posters & Promotional Designs",
        "Logos & Brand Assets",
        "Presentation & Marketing Graphics"
      ]
    }
  ],
  "approach": [
    {
      "id": "app-1",
      "number": "01",
      "step": "01",
      "title": "Discovery & Architecture",
      "text": "Deep-diving into problem statements, defining user personas, and crafting architectural component systems before writing code.",
      "description": "Deep-diving into problem statements, defining user personas, and crafting architectural component systems before writing code."
    },
    {
      "id": "app-2",
      "number": "02",
      "step": "02",
      "title": "Engineering & Craft",
      "text": "Writing semantic, performant, and type-safe front-end code with clean separations of concerns and modular components.",
      "description": "Writing semantic, performant, and type-safe front-end code with clean separations of concerns and modular components."
    },
    {
      "id": "app-3",
      "number": "03",
      "step": "03",
      "title": "Refinement & Polish",
      "text": "Benchmarking Core Web Vitals, testing across viewport breakpoints, ensuring AA accessibility, and perfecting micro-delights.",
      "description": "Benchmarking Core Web Vitals, testing across viewport breakpoints, ensuring AA accessibility, and perfecting micro-delights."
    }
  ],
  "stats": [
    {
      "id": "stat-1",
      "label": "Years of Experience",
      "value": "04+"
    },
    {
      "id": "stat-2",
      "label": "Projects Completed",
      "value": "35+"
    },
    {
      "id": "stat-3",
      "label": "Clients Served",
      "value": "20+"
    }
  ],
  "skillGroups": [
    {
      "id": "group-1",
      "groupName": "Core Skills",
      "tags": [
        "Semantic HTML5",
        "Modern CSS3 / SCSS",
        "JavaScript (ES6+)",
        "Responsive Web Design",
        "Web Accessibility (a11y)"
      ]
    },
    {
      "id": "group-2",
      "groupName": "Frontend Tech",
      "tags": [
        "CSS Variables & Layouts",
        "DOM Manipulation",
        "REST APIs & Fetch",
        "Single Page Architecture",
        "Cross-Browser Compatibility"
      ]
    },
    {
      "id": "group-3",
      "groupName": "Design Tools",
      "tags": [
        "Figma & FigJam",
        "Wireframing & Prototyping",
        "Design Tokens",
        "Typography & Hierarchy",
        "Color Theory & Contrast"
      ]
    },
    {
      "id": "group-4",
      "groupName": "Tools & Interaction",
      "tags": [
        "Git & GitHub",
        "Chrome DevTools",
        "Performance Audits",
        "WordPress Development",
        "Micro-Interactions"
      ]
    }
  ],
  "skills": [
    {
      "id": "skill-1",
      "category": "Core Skills",
      "items": [
        "HTML5",
        "CSS3",
        "JavaScript",
        "UI/UX design",
        "Graphic Design",
        "Git/Github"
      ],
      "proficiency": 95,
      "icon": "⚡"
    },
    {
      "id": "skill-2",
      "category": "Full-Stack Tech",
      "items": [
        "CSS",
        "HTML",
        "REST APIs & Fetch",
        "Database Integration",
        "Python"
      ],
      "proficiency": 92,
      "icon": "💻"
    },
    {
      "id": "sk-1790789250362",
      "category": "App Development",
      "icon": "📱",
      "proficiency": 90,
      "items": [
        "Flutter",
        "Dart",
        "Cross-Platform Development",
        "Responsive App UI",
        "API Integration",
        "Offline-First Development"
      ]
    },
    {
      "id": "skill-4",
      "category": "MS Office & Productivity",
      "items": [
        "Microsoft Word",
        "Microsoft PowerPoint",
        "Microsoft Excel",
        "Document Formatting",
        "Presentation Design",
        "Spreadsheet Management"
      ],
      "proficiency": 86,
      "icon": "🛠️"
    },
    {
      "id": "skill-3",
      "category": "Design Tools",
      "items": [
        "Figma",
        "Canva",
        "Adobe"
      ],
      "proficiency": 83,
      "icon": "🎨"
    }
  ],
  "projects": [
    {
      "id": "yaschi-com",
      "repoName": "YASCHI.com",
      "title": "Yaschi",
      "category": "Design Systems",
      "summary": "Yaschi is a creative web developer and designer specializing in modern websites, UI/UX design, graphic design, and professional digital solutions.",
      "description": "# Yaschi – Creative Digital Portfolio & Services\n\nYaschi is a creative digital identity built around modern web development, innovative design, and user-focused digital experiences. The project represents a combination of creativity and technology, showcasing skills in front-end development, UI/UX design, graphic design, and digital solutions.\n\n### Project Overview\n\nThe goal of Yaschi is to create a professional digital presence that highlights creative capabilities, technical expertise, and a passion for building visually appealing and functional digital products.\n\n### Design & Development\n\nThe project focuses on a modern, minimal, and responsive design approach, combining clean layouts, thoughtful typography, smooth interactions, and intuitive navigation.\n\nThe visual identity emphasizes simplicity and elegance while maintaining a distinctive creative personality.\n\n### Key Features\n\n* Modern and responsive website design.\n* Clean and interactive user interface.\n* User-friendly navigation and layouts.\n* Creative graphic design and visual assets.\n* Professional presentation of skills and services.\n* Focus on accessibility and usability.\n\n### Technologies & Skills\n\nHTML, CSS, JavaScript, UI/UX Design, Responsive Web Design, Graphic Design, and Front-End Development.\n\n### Project Vision\n\nYaschi aims to bridge the gap between creativity and technology by transforming ideas into meaningful digital experiences. It reflects a commitment to continuous learning, innovation, and delivering quality work.",
      "image": "https://i.ibb.co/PvZT0wyK/preview.png",
      "gallery": [
        "./assets/project-1.svg"
      ],
      "tags": [
        "HTML5",
        "CSS3",
        "JavaScript",
        "Responsive Design",
        "Front-End Development",
        "UI/UX Design",
        "Figma",
        "Web Design",
        "VS Code"
      ],
      "language": "HTML",
      "stargazers_count": 0,
      "forks_count": 0,
      "updated_at": "2026-11-29T07:02:50Z",
      "created_at": "2026-10-02T15:14:26Z",
      "html_url": "https://github.com/yaminii-sahu/YASCHI.com.git",
      "githubUrl": "https://github.com/yaminii-sahu/YASCHI.com.git",
      "homepage": "https://yaschi-com.vercel.app",
      "liveUrl": "https://yaschi-com.vercel.app",
      "demoUrl": "https://yaschi-com.vercel.app",
      "visible": true,
      "featured": true,
      "isGithub": true,
      "hasLiveDemo": true,
      "pinned": true,
      "order": 999,
      "isCustomized": true,
      "projectUrl": "./project.html?id=yaschi-com"
    },
    {
      "id": "vidyatri",
      "repoName": "VidyaTri",
      "title": "VidyaTri",
      "category": "Web Apps",
      "summary": "VidyaTri — a Flutter/Dart-based, offline-first, gamified educational app",
      "description": "VidyaTri — a Flutter/Dart-based, offline-first, gamified educational app",
      "image": "./assets/vidyatri-preview.png",
      "gallery": [
        "https://s0.wp.com/mshots/v1/https%3A%2F%2Fvidyatri.vercel.app?w=900&h=560"
      ],
      "tags": [
        "JavaScript"
      ],
      "language": "JavaScript",
      "stargazers_count": 0,
      "forks_count": 0,
      "updated_at": "2026-11-29T16:17:35Z",
      "created_at": "2026-11-29T12:35:27Z",
      "html_url": "https://github.com/yaminii-sahu/VidyaTri",
      "githubUrl": "https://github.com/yaminii-sahu/VidyaTri",
      "homepage": "https://vidyatri.vercel.app",
      "liveUrl": "https://vidyatri.vercel.app",
      "demoUrl": "https://vidyatri.vercel.app",
      "visible": true,
      "featured": false,
      "isGithub": true,
      "projectUrl": "./project.html?id=vidyatri"
    },
    {
      "id": "likhai",
      "repoName": "LikhAI",
      "title": "LikhAI",
      "category": "Mobile Apps",
      "summary": "LIKH AI - Your handwriting. Digitized. AI-powered handwriting digitization app built with Flutter & FastAPI.",
      "description": "LIKH AI - Your handwriting. Digitized. AI-powered handwriting digitization app built with Flutter & FastAPI.",
      "image": "./assets/likhai-preview.png",
      "gallery": [
        "./assets/likhai-preview.svg"
      ],
      "tags": [
        "Dart"
      ],
      "language": "Dart",
      "stargazers_count": 0,
      "forks_count": 0,
      "updated_at": "2026-11-29T12:23:45Z",
      "created_at": "2026-10-02T17:07:26Z",
      "html_url": "https://github.com/yaminii-sahu/LikhAI",
      "githubUrl": "https://github.com/yaminii-sahu/LikhAI",
      "homepage": "https://likhai-one.vercel.app/",
      "liveUrl": "https://likhai-one.vercel.app/",
      "demoUrl": "https://likhai-one.vercel.app/",
      "visible": true,
      "featured": false,
      "isGithub": true,
      "hasLiveDemo": true,
      "pinned": false,
      "order": 999,
      "isCustomized": true,
      "projectUrl": "./project.html?id=likhai"
    },
    {
      "id": "kishanverify",
      "repoName": "KishanVerify",
      "title": "KishanVerify",
      "category": "Web Apps",
      "summary": "KisanVerify is a farmer-centric platform that helps farmers verify agricultural loans, MSP payments, crop insurance, and government scheme eligibil...",
      "description": "KisanVerify is a farmer-centric platform that helps farmers verify agricultural loans, MSP payments, crop insurance, and government scheme eligibility. It provides financial transparency through discrepancy detection, AI-powered policy explanations, multilingual voice assistance, and easy-to-understand reports.",
      "image": "./assets/kishanverify-preview.png",
      "gallery": [
        "https://raw.githubusercontent.com/yaminii-sahu/KishanVerify/main/docs/KisanVerify%20Agricultural%20Dashboard%20Mockup-1.png",
        "https://raw.githubusercontent.com/yaminii-sahu/KishanVerify/main/docs/KisanVerify%20Agricultural%20App%20Screens.png"
      ],
      "tags": [
        "TypeScript"
      ],
      "language": "TypeScript",
      "stargazers_count": 2,
      "forks_count": 0,
      "updated_at": "2026-11-29T11:07:40Z",
      "created_at": "2026-11-22T17:09:14Z",
      "html_url": "https://github.com/yaminii-sahu/KishanVerify",
      "githubUrl": "https://github.com/yaminii-sahu/KishanVerify",
      "homepage": "https://kishanverify.onrender.com",
      "liveUrl": "https://kishanverify.onrender.com",
      "demoUrl": "https://kishanverify.onrender.com",
      "visible": true,
      "featured": false,
      "isGithub": true,
      "hasLiveDemo": true,
      "pinned": false,
      "order": 999,
      "isCustomized": true,
      "projectUrl": "./project.html?id=kishanverify"
    },
    {
      "id": "sveglio-ai",
      "repoName": "SVEGLIO.ai",
      "title": "SVEGLIO.ai",
      "category": "AI & ML",
      "summary": "SVEGLIO AI is a secure, on-premise agentic AI workbench for confidential industrial and enterprise environments. It uses open-weight Qwen models, L...",
      "description": "SVEGLIO AI is a secure, on-premise agentic AI workbench for confidential industrial and enterprise environments. It uses open-weight Qwen models, Local RAG, OCR and multimodal AI to analyze documents, automate tasks, generate reports and presentations, and deliver verified insights while keeping sensitive data within the organization.",
      "image": "https://opengraph.githubassets.com/1/Runtime-Terror-SIH/SVEGLIO.ai",
      "gallery": [
        "https://opengraph.githubassets.com/1/Runtime-Terror-SIH/SVEGLIO.ai"
      ],
      "tags": [
        "Python"
      ],
      "language": "Python",
      "stargazers_count": 1,
      "forks_count": 0,
      "updated_at": "2026-09-19T12:49:04Z",
      "created_at": "2026-09-11T05:56:55Z",
      "html_url": "https://github.com/Runtime-Terror-SIH/SVEGLIO.ai",
      "githubUrl": "https://github.com/Runtime-Terror-SIH/SVEGLIO.ai",
      "homepage": "",
      "liveUrl": "",
      "demoUrl": "",
      "visible": true,
      "featured": false,
      "isGithub": true,
      "hasLiveDemo": false,
      "pinned": false,
      "order": 999,
      "projectUrl": "./project.html?id=sveglio-ai"
    },
    {
      "id": "dhansetu",
      "repoName": "DhanSETU",
      "title": "DhanSETU",
      "category": "Mobile Apps",
      "summary": " DhanSETU  is a privacy-focused fraud detection layer that identifies potentially scam-driven UPI payments using transaction patterns, user behavio...",
      "description": " DhanSETU  is a privacy-focused fraud detection layer that identifies potentially scam-driven UPI payments using transaction patterns, user behavior, and risk signals. It provides real-time warnings and intervention before payment completion, helping users avoid social-engineering and Authorized Push Payment (APP) fraud.",
      "image": "https://opengraph.githubassets.com/1/DHANSETU-DCGC/DhanSETU",
      "gallery": [
        "https://opengraph.githubassets.com/1/DHANSETU-DCGC/DhanSETU"
      ],
      "tags": [
        "Dart"
      ],
      "language": "Dart",
      "stargazers_count": 1,
      "forks_count": 0,
      "updated_at": "2026-09-22T19:32:20Z",
      "created_at": "2026-09-22T19:02:20Z",
      "html_url": "https://github.com/DHANSETU-DCGC/DhanSETU",
      "githubUrl": "https://github.com/DHANSETU-DCGC/DhanSETU",
      "homepage": "",
      "liveUrl": "",
      "demoUrl": "",
      "visible": true,
      "featured": false,
      "isGithub": true,
      "hasLiveDemo": false,
      "pinned": false,
      "order": 999,
      "projectUrl": "./project.html?id=dhansetu"
    },
    {
      "id": "pactly",
      "repoName": "PACTLY",
      "title": "PACTLY",
      "category": "Web Apps",
      "summary": "PACTLY — collaborative TypeScript project.",
      "description": "PACTLY — collaborative TypeScript project.",
      "image": "https://opengraph.githubassets.com/1/PACTLY-DCGC/PACTLY",
      "gallery": [
        "https://opengraph.githubassets.com/1/PACTLY-DCGC/PACTLY"
      ],
      "tags": [
        "TypeScript"
      ],
      "language": "TypeScript",
      "stargazers_count": 1,
      "forks_count": 0,
      "updated_at": "2026-09-23T17:49:20Z",
      "created_at": "2026-09-23T17:18:13Z",
      "html_url": "https://github.com/PACTLY-DCGC/PACTLY",
      "githubUrl": "https://github.com/PACTLY-DCGC/PACTLY",
      "homepage": "",
      "liveUrl": "",
      "demoUrl": "",
      "visible": true,
      "featured": false,
      "isGithub": true,
      "hasLiveDemo": false,
      "pinned": false,
      "order": 999,
      "projectUrl": "./project.html?id=pactly"
    }
  ],
  "profile": {
    "name": "Yamini Sahu",
    "initials": "YS",
    "title": "B.Tech CSE Student",
    "greeting": "I am Yamini Sahu",
    "tagline": "CSE student and developer exploring frontend, full-stack development, UI/UX ,Graphic designing and AI to create useful, modern products.",
    "avatarUrl": "./assets/profile-photo.png",
    "avatarUrlDark": "./assets/profile-photo.png",
    "avatarUrlLight": "./assets/profile-photo.png",
    "resumeUrl": "https://drive.google.com/file/d/1fuSgjlcZ5kSdXb_IhC-eLFno_hgqY7AG/view?usp=sharing",
    "resumeFileName": "Yamini_Sahu_Resume.pdf",
    "resumeButtonText": "Download Resume",
    "cvUrl": "https://drive.google.com/file/d/1A8fdxlEqwiD20Y6QT3l-fIFpc7l4HyDT/view?usp=sharing",
    "cvFileName": "_Yamini_Sahu_CV.pdf",
    "cvButtonText": "Download CV",
    "availableForHire": true,
    "availabilityText": "Available for new projects",
    "socialLinks": {
      "github": "https://github.com/yaminii-sahu",
      "linkedin": "https://www.linkedin.com/in/yaminii-sahu",
      "instagram": "https://www.instagram.com/yamini.sahuu/",
      "email": "yaminisahu1302@gmail.com",
      "x": "https://x.com/YaminiiSahu"
    }
  },
  "about": {
    "heading": "About Me",
    "subheading": "Developer, designer, and problem solver turning ideas into meaningful digital products.",
    "bio": "I’m a developer and creative problem solver who enjoys turning ideas into modern digital experiences. I work across web development, AI, Flutter apps, dashboards, CMS, UI/UX, and graphic design. I love learning new technologies, solving real-world problems, and transforming simple ideas into functional, engaging, and polished products.",
    "approach": [
      {
        "step": "01",
        "title": "Discover & Plan",
        "description": "Understanding the idea, defining the goals, and planning the right solution before development begins. I focus on the problem, target users, required features, and overall project structure to create a clear direction."
      },
      {
        "step": "02",
        "title": "Design & Build",
        "description": "Turning ideas into clean, functional, and engaging digital experiences through design and development.\n\nI combine UI/UX, frontend, backend, AI, and app development to build products that are responsive, intuitive, and practical."
      },
      {
        "step": "03",
        "title": "Test & Refine",
        "description": "Testing, improving, and polishing every part of the product to create a smooth final experience.\n\nI fix issues, improve responsiveness and performance, test across devices, and refine the details before delivery."
      }
    ],
    "timeline": [
      {
        "year": "2025 — Present",
        "role": "B.Tech — Computer Science & Engineering",
        "company": "Shri Shankaracharya Technical Campus",
        "description": "Pursuing Computer Science Engineering with a focus on software development, web technologies, AI, and emerging technologies."
      },
      {
        "year": "2025",
        "role": "Higher Secondary Education — PCM",
        "company": "Nirmala Rani Vidyalaya",
        "description": "Completed higher secondary education with Physics, Chemistry, and Mathematics."
      }
    ],
    "stats": [
      {
        "id": "stat-1",
        "value": "04+",
        "label": "Years of Experience"
      },
      {
        "id": "stat-2",
        "value": "35+",
        "label": "Projects Completed"
      },
      {
        "id": "stat-3",
        "value": "25+",
        "label": "Clients Served"
      }
    ],
    "showStats": false,
    "badgeText": "Full Biography & Ethos",
    "showBadge": false,
    "heroTitle": "A Computer Science Engineer Building Beyond Code.",
    "approachHeading": "My Approach to Building",
    "approachSubheading": "From understanding the problem to building, testing, and refining the solution.",
    "showTimeline": true,
    "experienceHeading": "Experience & Education",
    "experienceSubheading": "My academic journey and the foundation behind what I build."
  },
  "pagesSeo": {
    "home": {
      "title": "Yamini Sahu — Front-End Developer & Designer",
      "description": "Crafting clean, accessible, and high-performance digital experiences with pixel perfection and modern web technologies.",
      "ogTitle": "Yamini Sahu — Front-End Developer & Designer"
    },
    "services": {
      "title": "Services — Yamini Sahu | Front-End Engineering & UI/UX",
      "description": "Explore tailored creative and engineering services including UI/UX design, frontend architecture, and design systems.",
      "ogTitle": "Services — Yamini Sahu"
    },
    "about": {
      "title": "About Me — Yamini Sahu | Background, Timeline & Approach",
      "description": "Learn more about Yamini Sahu's journey, engineering philosophy, approach to digital products, and career timeline.",
      "ogTitle": "About Me — Yamini Sahu"
    },
    "skills": {
      "title": "Skills & Capabilities — Yamini Sahu | Technologies & Tooling",
      "description": "A comprehensive overview of frontend proficiencies, design competencies, and development toolkits.",
      "ogTitle": "Skills & Capabilities — Yamini Sahu"
    },
    "projects": {
      "title": "Featured Projects — Yamini Sahu | Portfolio Showcase",
      "description": "A curated collection of web applications, design systems, and interaction experiments.",
      "ogTitle": "Featured Projects — Yamini Sahu"
    },
    "projectDetail": {
      "title": "Project Details — Yamini Sahu",
      "description": "In-depth case study, tech stack breakdown, and live demos.",
      "ogTitle": "Project Details — Yamini Sahu"
    },
    "contact": {
      "title": "Contact — Let's Talk | Yamini Sahu",
      "description": "Get in touch for project inquiries, freelance collaborations, or engineering consultations.",
      "ogTitle": "Contact — Yamini Sahu"
    }
  },
  "sectionsVisibility": {
    "hero": true,
    "services": true,
    "about": true,
    "skills": true,
    "projects": true,
    "contact": true,
    "stats": false
  },
  "toolsList": [
    "VS Code",
    "Figma",
    "Git",
    "GitHub",
    "Chrome DevTools",
    "WordPress",
    "Postman",
    "Lighthouse",
    "Vercel",
    "Node.js"
  ],
  "projectCategories": [
    "All",
    "Web Apps",
    "Design Systems",
    "Interaction"
  ],
  "contact": {
    "heading": "Let's Talk",
    "subheading": "Have a project in mind, an opportunity to discuss, or just want to connect? My inbox is always open.",
    "email": "yaminisahu1302@gmail.com",
    "location": "Bhilai (Dist: DURG) Chhattisgarh",
    "formHeading": "Send a Message",
    "formButtonText": "Send Message"
  },
  "footer": {
    "text": "© Yamini Sahu. All rights reserved.",
    "subtext": "Designed & coded with attention to every pixel and keystroke."
  },
  "whatIDo": {
    "heading": "What I Do",
    "subtitle": "From websites and apps to AI-powered solutions, I build ideas into functional products."
  },
  "servicesPage": {
    "heading": "Services & Offerings",
    "subtitle": "A range of creative and technical services to bring your ideas to life."
  },
  "skillsHeading": "Skills & Technologies",
  "skillsSubtitle": "A blend of development, AI, design, and creative tools shaping my work",
  "toolsStackHeading": "Development & Design Stack",
  "toolsStackSubtitle": "The software, build utilities, and platforms I rely on day-to-day to ship production software.",
  "projectsPage": {
    "heading": "Selected Works",
    "subtitle": "Projects that reflect my journey across development, AI, design, and technology."
  },
  "homeProjects": {
    "heading": "Featured Projects",
    "subtitle": "A curated selection of recent work blending technical engineering with high-touch aesthetic execution."
  },
  "messages": []
};

  async function getContent(forceRefresh = false) {
    if (cachedContent && !forceRefresh) {
      return cachedContent;
    }

    // 1. Try local / serverless Express API endpoint
    try {
      const response = await fetch('/api/content');
      if (response.ok) {
        const data = await response.json();
        cachedContent = data;
        window.portfolioData = data;
        try {
          localStorage.setItem('portfolio_offline_data', JSON.stringify(data));
        } catch (e) {}
        applyDynamicAccents();
        return data;
      }
    } catch (e) {
      // Primary fetch failed (likely file:/// protocol or offline)
    }

    // 2. If opened via file:/// protocol, try localhost:3000
    if (window.location.protocol === 'file:') {
      try {
        const res3000 = await fetch('http://localhost:3000/api/content');
        if (res3000.ok) {
          const data3000 = await res3000.json();
          cachedContent = data3000;
          window.portfolioData = data3000;
          try {
            localStorage.setItem('portfolio_offline_data', JSON.stringify(data3000));
          } catch (e) {}
          applyDynamicAccents();
          return data3000;
        }
      } catch (e) {}
    }

    // 3. Fallback to localStorage offline copy if available
    try {
      const stored = localStorage.getItem('portfolio_offline_data');
      if (stored) {
        const parsed = JSON.parse(stored);
        cachedContent = parsed;
        window.portfolioData = parsed;
        applyDynamicAccents();
        return parsed;
      }
    } catch (e) {}

    // 4. Default embedded fallback
    cachedContent = JSON.parse(JSON.stringify(DEFAULT_CONTENT));
    window.portfolioData = cachedContent;
    applyDynamicAccents();
    return cachedContent;
  }

  function applyDynamicAccents() {
    if (window.ThemeEngine) {
      const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
      window.ThemeEngine.applyDynamicAccents(currentTheme);
    }
  }

  async function saveContent(content) {
    let endpoint = '/api/content';
    if (window.location.protocol === 'file:') {
      endpoint = 'http://localhost:3000/api/content';
    }

    try {
      const response = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(content)
      });

      const data = await response.json();
      if (response.ok && data.success) {
        cachedContent = data.content;
        window.portfolioData = data.content;
        try {
          localStorage.setItem('portfolio_offline_data', JSON.stringify(data.content));
        } catch (e) {}
        return { success: true, content: data.content };
      }
      return { success: false, error: data.error || 'Failed to save' };
    } catch (err) {
      // Offline fallback save
      cachedContent = content;
      window.portfolioData = content;
      try {
        localStorage.setItem('portfolio_offline_data', JSON.stringify(content));
      } catch (e) {}
      return { success: true, content, offline: true };
    }
  }

  async function resetContent() {
    let endpoint = '/api/content/reset';
    if (window.location.protocol === 'file:') {
      endpoint = 'http://localhost:3000/api/content/reset';
    }

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });

      const data = await response.json();
      if (response.ok && data.success) {
        cachedContent = data.content;
        window.portfolioData = data.content;
        return { success: true, content: data.content };
      }
      return { success: false, error: data.error || 'Failed to reset' };
    } catch (err) {
      cachedContent = JSON.parse(JSON.stringify(DEFAULT_CONTENT));
      window.portfolioData = cachedContent;
      return { success: true, content: cachedContent, offline: true };
    }
  }

  async function uploadFile(file) {
    let endpoint = '/api/upload';
    if (window.location.protocol === 'file:') {
      endpoint = 'http://localhost:3000/api/upload';
    }

    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch(endpoint, {
      method: 'POST',
      body: formData
    });

    const data = await response.json();
    return { ok: response.ok, data };
  }

  async function getProjects({ force = false } = {}) {
    let endpoint = force ? '/api/projects?sync=true' : '/api/projects';
    if (window.location.protocol === 'file:') {
      endpoint = `http://localhost:3000${endpoint}`;
    }

    try {
      const response = await fetch(endpoint);
      const data = await response.json();
      if (response.ok && data.success && Array.isArray(data.projects)) {
        if (window.portfolioData) {
          window.portfolioData.projects = data.projects;
        }
        return { success: true, projects: data.projects, stats: data.stats, cached: data.cached, lastUpdated: data.lastUpdated };
      }
      return { success: false, projects: [] };
    } catch (err) {
      console.warn('[API] Could not fetch /api/projects, falling back to static & public GitHub sync:', err.message);
      const content = await getContent();
      const baseProjects = Array.isArray(content.projects) ? [...content.projects] : [];
      try {
        const ghRes = await fetch('https://api.github.com/users/yaminii-sahu/repos?per_page=100&sort=updated');
        if (ghRes.ok) {
          const repos = await ghRes.json();
          if (Array.isArray(repos)) {
            const knownRepos = new Set(baseProjects.map(p => (p.repoName || p.title || '').toLowerCase()));
            for (const repo of repos) {
              if (!repo || repo.fork || repo.archived) continue;
              const nameLower = (repo.name || '').toLowerCase();
              if (nameLower === 'portfolio-website' || nameLower === 'yaminii-sahu') continue;
              if (knownRepos.has(nameLower) || knownRepos.has(nameLower.replace(/\.com$/i, ''))) continue;
              baseProjects.push({
                id: nameLower.replace(/[^a-z0-9]+/g, '-'),
                repoName: repo.name,
                title: repo.name,
                category: repo.language ? `${repo.language} Apps` : 'Web Apps',
                summary: repo.description || 'No description yet, add one in your GitHub repo or CMS.',
                description: repo.description || 'No description yet, add one in your GitHub repo or CMS.',
                image: `https://opengraph.githubassets.com/1/yaminii-sahu/${repo.name}`,
                gallery: [`https://opengraph.githubassets.com/1/yaminii-sahu/${repo.name}`],
                tags: (Array.isArray(repo.topics) && repo.topics.length) ? repo.topics : (repo.language ? [repo.language] : ['GitHub']),
                language: repo.language || '',
                stargazers_count: repo.stargazers_count || 0,
                updated_at: repo.updated_at,
                html_url: repo.html_url,
                githubUrl: repo.html_url,
                homepage: repo.homepage || '',
                liveUrl: repo.homepage || '',
                demoUrl: repo.homepage || '',
                hasLiveDemo: Boolean(repo.homepage),
                visible: true,
                featured: false,
                isGithub: true,
                projectUrl: `./project.html?id=${nameLower.replace(/[^a-z0-9]+/g, '-')}`
              });
            }
          }
        }
      } catch (_) {}
      if (window.portfolioData) {
        window.portfolioData.projects = baseProjects;
      }
      return { success: true, projects: baseProjects, offline: true };
    }
  }

  async function syncProjects() {
    let endpoint = '/api/projects/sync';
    if (window.location.protocol === 'file:') {
      endpoint = `http://localhost:3000${endpoint}`;
    }

    try {
      const response = await fetch(endpoint, { method: 'POST' });
      const data = await response.json();
      if (response.ok && data.success && Array.isArray(data.projects)) {
        if (window.portfolioData) {
          window.portfolioData.projects = data.projects;
        }
        return { success: true, projects: data.projects, stats: data.stats, lastUpdated: data.lastUpdated };
      }
      return { success: false, error: data.error || 'Failed to sync' };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  function setContent(data) {
    cachedContent = data;
    window.portfolioData = data;
  }

  function clearCache() {
    cachedContent = null;
  }

  window.portfolioAPI = {
    getContent,
    getProjects,
    syncProjects,
    saveContent,
    resetContent,
    uploadFile,
    setContent,
    clearCache
  };

})();

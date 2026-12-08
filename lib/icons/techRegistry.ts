const DEVICON_BASE_URL =
  "https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons";

export type ConceptualIconName =
  | "Network"
  | "Webhook"
  | "Zap"
  | "Layers"
  | "Scale"
  | "Database"
  | "Users"
  | "ShieldCheck"
  | "Handshake"
  | "Palette"
  | "FlaskConical"
  | "Lock"
  | "Cloud"
  | "Cpu"
  | "Accessibility"
  | "Gauge"
  | "Boxes"
  | "Binary"
  | "Radio"
  | "Briefcase";

export interface ResolvedTechIcon {
  tech: string;
  kind: "devicon" | "lucide" | "fallback";
  url?: string;
  slug?: string;
  lucideIcon?: ConceptualIconName;
}

/**
 * Verified Devicon icon paths (80+ modern engineering technologies).
 * Values are "<folder>/<file>" relative to DEVICON_BASE_URL.
 */
const DEVICON_PATHS: Record<string, { slug: string; file: string }> = {
  // Frontend & JS/TS ecosystem
  react: { slug: "react", file: "react/react-original.svg" },
  "react.js": { slug: "react", file: "react/react-original.svg" },
  reactjs: { slug: "react", file: "react/react-original.svg" },
  "react native": { slug: "react", file: "react/react-original.svg" },
  nextjs: { slug: "nextjs", file: "nextjs/nextjs-original.svg" },
  "next.js": { slug: "nextjs", file: "nextjs/nextjs-original.svg" },
  next: { slug: "nextjs", file: "nextjs/nextjs-original.svg" },
  vue: { slug: "vuejs", file: "vuejs/vuejs-original.svg" },
  vuejs: { slug: "vuejs", file: "vuejs/vuejs-original.svg" },
  "vue.js": { slug: "vuejs", file: "vuejs/vuejs-original.svg" },
  nuxt: { slug: "nuxtjs", file: "nuxtjs/nuxtjs-original.svg" },
  nuxtjs: { slug: "nuxtjs", file: "nuxtjs/nuxtjs-original.svg" },
  "nuxt.js": { slug: "nuxtjs", file: "nuxtjs/nuxtjs-original.svg" },
  angular: { slug: "angular", file: "angular/angular-original.svg" },
  angularjs: { slug: "angular", file: "angular/angular-original.svg" },
  "angular.js": { slug: "angular", file: "angular/angular-original.svg" },
  svelte: { slug: "svelte", file: "svelte/svelte-original.svg" },
  sveltekit: { slug: "svelte", file: "svelte/svelte-original.svg" },
  typescript: { slug: "typescript", file: "typescript/typescript-original.svg" },
  ts: { slug: "typescript", file: "typescript/typescript-original.svg" },
  javascript: { slug: "javascript", file: "javascript/javascript-original.svg" },
  js: { slug: "javascript", file: "javascript/javascript-original.svg" },
  html: { slug: "html5", file: "html5/html5-original.svg" },
  html5: { slug: "html5", file: "html5/html5-original.svg" },
  css: { slug: "css3", file: "css3/css3-original.svg" },
  css3: { slug: "css3", file: "css3/css3-original.svg" },
  sass: { slug: "sass", file: "sass/sass-original.svg" },
  scss: { slug: "sass", file: "sass/sass-original.svg" },
  tailwind: { slug: "tailwindcss", file: "tailwindcss/tailwindcss-original.svg" },
  tailwindcss: { slug: "tailwindcss", file: "tailwindcss/tailwindcss-original.svg" },
  bootstrap: { slug: "bootstrap", file: "bootstrap/bootstrap-original.svg" },
  redux: { slug: "redux", file: "redux/redux-original.svg" },
  webpack: { slug: "webpack", file: "webpack/webpack-original.svg" },
  vite: { slug: "vitejs", file: "vitejs/vitejs-original.svg" },
  vitejs: { slug: "vitejs", file: "vitejs/vitejs-original.svg" },
  babel: { slug: "babel", file: "babel/babel-original.svg" },
  storybook: { slug: "storybook", file: "storybook/storybook-original.svg" },
  figma: { slug: "figma", file: "figma/figma-original.svg" },

  // Backend languages & frameworks
  node: { slug: "nodejs", file: "nodejs/nodejs-original.svg" },
  nodejs: { slug: "nodejs", file: "nodejs/nodejs-original.svg" },
  "node.js": { slug: "nodejs", file: "nodejs/nodejs-original.svg" },
  express: { slug: "express", file: "express/express-original.svg" },
  expressjs: { slug: "express", file: "express/express-original.svg" },
  "express.js": { slug: "express", file: "express/express-original.svg" },
  nestjs: { slug: "nestjs", file: "nestjs/nestjs-original.svg" },
  python: { slug: "python", file: "python/python-original.svg" },
  django: { slug: "django", file: "django/django-plain.svg" },
  fastapi: { slug: "fastapi", file: "fastapi/fastapi-original.svg" },
  flask: { slug: "flask", file: "flask/flask-original.svg" },
  java: { slug: "java", file: "java/java-original.svg" },
  spring: { slug: "spring", file: "spring/spring-original.svg" },
  "spring boot": { slug: "spring", file: "spring/spring-original.svg" },
  springboot: { slug: "spring", file: "spring/spring-original.svg" },
  go: { slug: "go", file: "go/go-original.svg" },
  golang: { slug: "go", file: "go/go-original.svg" },
  rust: { slug: "rust", file: "rust/rust-original.svg" },
  "c++": { slug: "cplusplus", file: "cplusplus/cplusplus-original.svg" },
  cpp: { slug: "cplusplus", file: "cplusplus/cplusplus-original.svg" },
  cplusplus: { slug: "cplusplus", file: "cplusplus/cplusplus-original.svg" },
  c: { slug: "c", file: "c/c-original.svg" },
  "c#": { slug: "csharp", file: "csharp/csharp-original.svg" },
  csharp: { slug: "csharp", file: "csharp/csharp-original.svg" },
  dotnet: { slug: "dotnetcore", file: "dotnetcore/dotnetcore-original.svg" },
  ".net": { slug: "dotnetcore", file: "dotnetcore/dotnetcore-original.svg" },
  kotlin: { slug: "kotlin", file: "kotlin/kotlin-original.svg" },
  swift: { slug: "swift", file: "swift/swift-original.svg" },
  flutter: { slug: "flutter", file: "flutter/flutter-original.svg" },
  dart: { slug: "dart", file: "dart/dart-original.svg" },
  ruby: { slug: "ruby", file: "ruby/ruby-original.svg" },
  rails: { slug: "rails", file: "rails/rails-plain.svg" },
  php: { slug: "php", file: "php/php-original.svg" },
  laravel: { slug: "laravel", file: "laravel/laravel-original.svg" },
  elixir: { slug: "elixir", file: "elixir/elixir-original.svg" },
  scala: { slug: "scala", file: "scala/scala-original.svg" },
  graphql: { slug: "graphql", file: "graphql/graphql-plain.svg" },
  "graph ql": { slug: "graphql", file: "graphql/graphql-plain.svg" },
  trpc: { slug: "trpc", file: "trpc/trpc-original.svg" },
  grpc: { slug: "grpc", file: "grpc/grpc-plain.svg" },

  // Databases, ORMs & messaging
  postgresql: { slug: "postgresql", file: "postgresql/postgresql-original.svg" },
  postgres: { slug: "postgresql", file: "postgresql/postgresql-original.svg" },
  mysql: { slug: "mysql", file: "mysql/mysql-original.svg" },
  sqlite: { slug: "sqlite", file: "sqlite/sqlite-original.svg" },
  mongodb: { slug: "mongodb", file: "mongodb/mongodb-original.svg" },
  mongo: { slug: "mongodb", file: "mongodb/mongodb-original.svg" },
  mongoose: { slug: "mongoose", file: "mongoose/mongoose-original.svg" },
  redis: { slug: "redis", file: "redis/redis-original.svg" },
  prisma: { slug: "prisma", file: "prisma/prisma-original.svg" },
  supabase: { slug: "supabase", file: "supabase/supabase-original.svg" },
  firebase: { slug: "firebase", file: "firebase/firebase-original.svg" },
  dynamodb: { slug: "dynamodb", file: "dynamodb/dynamodb-original.svg" },
  cassandra: { slug: "cassandra", file: "cassandra/cassandra-original.svg" },
  elasticsearch: {
    slug: "elasticsearch",
    file: "elasticsearch/elasticsearch-original.svg",
  },
  kafka: { slug: "apachekafka", file: "apachekafka/apachekafka-original.svg" },
  "apache kafka": {
    slug: "apachekafka",
    file: "apachekafka/apachekafka-original.svg",
  },
  rabbitmq: { slug: "rabbitmq", file: "rabbitmq/rabbitmq-original.svg" },

  // Cloud, DevOps & Infrastructure
  aws: {
    slug: "amazonwebservices",
    file: "amazonwebservices/amazonwebservices-plain-wordmark.svg",
  },
  "amazon web services": {
    slug: "amazonwebservices",
    file: "amazonwebservices/amazonwebservices-plain-wordmark.svg",
  },
  gcp: { slug: "googlecloud", file: "googlecloud/googlecloud-original.svg" },
  "google cloud": {
    slug: "googlecloud",
    file: "googlecloud/googlecloud-original.svg",
  },
  azure: { slug: "azure", file: "azure/azure-original.svg" },
  docker: { slug: "docker", file: "docker/docker-original.svg" },
  kubernetes: { slug: "kubernetes", file: "kubernetes/kubernetes-plain.svg" },
  k8s: { slug: "kubernetes", file: "kubernetes/kubernetes-plain.svg" },
  terraform: { slug: "terraform", file: "terraform/terraform-original.svg" },
  linux: { slug: "linux", file: "linux/linux-original.svg" },
  nginx: { slug: "nginx", file: "nginx/nginx-original.svg" },
  vercel: { slug: "vercel", file: "vercel/vercel-original.svg" },
  netlify: { slug: "netlify", file: "netlify/netlify-original.svg" },
  cloudflare: { slug: "cloudflare", file: "cloudflare/cloudflare-original.svg" },
  git: { slug: "git", file: "git/git-original.svg" },
  github: { slug: "github", file: "github/github-original.svg" },
  gitlab: { slug: "gitlab", file: "gitlab/gitlab-original.svg" },
  jenkins: { slug: "jenkins", file: "jenkins/jenkins-original.svg" },
  prometheus: { slug: "prometheus", file: "prometheus/prometheus-original.svg" },
  grafana: { slug: "grafana", file: "grafana/grafana-original.svg" },

  // Data, AI/ML & Testing
  pytorch: { slug: "pytorch", file: "pytorch/pytorch-original.svg" },
  tensorflow: { slug: "tensorflow", file: "tensorflow/tensorflow-original.svg" },
  pandas: { slug: "pandas", file: "pandas/pandas-original.svg" },
  numpy: { slug: "numpy", file: "numpy/numpy-original.svg" },
  spark: { slug: "apachespark", file: "apachespark/apachespark-original.svg" },
  airflow: {
    slug: "apacheairflow",
    file: "apacheairflow/apacheairflow-original.svg",
  },
  jest: { slug: "jest", file: "jest/jest-plain.svg" },
  vitest: { slug: "vitest", file: "vitest/vitest-original.svg" },
  playwright: { slug: "playwright", file: "playwright/playwright-original.svg" },
  cypress: { slug: "cypressio", file: "cypressio/cypressio-original.svg" },
  selenium: { slug: "selenium", file: "selenium/selenium-original.svg" },
  npm: { slug: "npm", file: "npm/npm-original-wordmark.svg" },
  yarn: { slug: "yarn", file: "yarn/yarn-original.svg" },
  pnpm: { slug: "pnpm", file: "pnpm/pnpm-original.svg" },
};

/**
 * Conceptual non-logo engineering skills mapped to clean local Lucide icons.
 */
export const CONCEPTUAL_SKILL_ICONS: Record<string, ConceptualIconName> = {
  "distributed systems": "Network",
  "system design": "Network",
  "rest apis": "Webhook",
  "rest api": "Webhook",
  rest: "Webhook",
  apis: "Webhook",
  api: "Webhook",
  caching: "Zap",
  queues: "Layers",
  "message queues": "Layers",
  "load balancing": "Scale",
  sharding: "Database",
  sql: "Database",
  nosql: "Database",
  databases: "Database",
  drizzle: "Database",
  snowflake: "Database",
  leadership: "Users",
  ownership: "ShieldCheck",
  collaboration: "Handshake",
  communication: "Users",
  mentoring: "Users",
  "stakeholder management": "Briefcase",
  "design systems": "Palette",
  testing: "FlaskConical",
  "unit testing": "FlaskConical",
  security: "Lock",
  authentication: "Lock",
  "cloud architecture": "Cloud",
  microservices: "Boxes",
  architecture: "Boxes",
  accessibility: "Accessibility",
  a11y: "Accessibility",
  performance: "Gauge",
  "web performance": "Gauge",
  algorithms: "Binary",
  "data structures": "Binary",
  webrtc: "Radio",
  "machine learning": "Cpu",
  ai: "Cpu",
};

/**
 * Flat slug lookup exported for compatibility with legacy `constants/index.ts`.
 */
export const TECH_SLUG_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(DEVICON_PATHS).map(([key, value]) => [key, value.slug])
);

function normalizeKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Synchronously resolves a technology or conceptual skill name into either
 * a verified Devicon URL, a local Lucide icon name, or a safe local fallback.
 * Performs zero network requests.
 */
export function resolveTechIcon(techName: string): ResolvedTechIcon {
  const clean = techName.trim();
  const key = normalizeKey(clean);
  const compactKey = key.replace(/\.js$/, "").replace(/\s+/g, "");

  const deviconMatch = DEVICON_PATHS[key] ?? DEVICON_PATHS[compactKey];
  if (deviconMatch) {
    return {
      tech: clean,
      kind: "devicon",
      slug: deviconMatch.slug,
      url: `${DEVICON_BASE_URL}/${deviconMatch.file}`,
    };
  }

  const conceptualMatch =
    CONCEPTUAL_SKILL_ICONS[key] ?? CONCEPTUAL_SKILL_ICONS[compactKey];
  if (conceptualMatch) {
    return {
      tech: clean,
      kind: "lucide",
      lucideIcon: conceptualMatch,
    };
  }

  return {
    tech: clean,
    kind: "fallback",
    url: "/tech.svg",
  };
}

export function resolveTechIcons(techArray: string[]): ResolvedTechIcon[] {
  return techArray
    .filter((t) => typeof t === "string" && t.trim().length > 0)
    .map((tech) => resolveTechIcon(tech));
}

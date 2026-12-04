import { PrismaClient } from "@prisma/client";
import type { TechnologyCategory } from "@prisma/client";

// Seed ~120 popular technologies across categories.
// Slug is the stable identifier used in tests; free-form slugs are accepted at runtime
// without being added here.

interface Tech {
  slug: string;
  label: string;
  category: TechnologyCategory;
}

const languages: Tech[] = [
  { slug: "html", label: "HTML", category: "language" },
  { slug: "css", label: "CSS", category: "language" },
  { slug: "javascript", label: "JavaScript", category: "language" },
  { slug: "typescript", label: "TypeScript", category: "language" },
  { slug: "python", label: "Python", category: "language" },
  { slug: "go", label: "Go", category: "language" },
  { slug: "rust", label: "Rust", category: "language" },
  { slug: "java", label: "Java", category: "language" },
  { slug: "kotlin", label: "Kotlin", category: "language" },
  { slug: "swift", label: "Swift", category: "language" },
  { slug: "csharp", label: "C#", category: "language" },
  { slug: "cpp", label: "C++", category: "language" },
  { slug: "c", label: "C", category: "language" },
  { slug: "ruby", label: "Ruby", category: "language" },
  { slug: "php", label: "PHP", category: "language" },
  { slug: "scala", label: "Scala", category: "language" },
  { slug: "haskell", label: "Haskell", category: "language" },
  { slug: "elixir", label: "Elixir", category: "language" },
  { slug: "dart", label: "Dart", category: "language" },
  { slug: "r", label: "R", category: "language" },
  { slug: "lua", label: "Lua", category: "language" },
  { slug: "perl", label: "Perl", category: "language" },
  { slug: "zig", label: "Zig", category: "language" },
];

const frameworks: Tech[] = [
  { slug: "react", label: "React", category: "framework" },
  { slug: "nextjs", label: "Next.js", category: "framework" },
  { slug: "vue", label: "Vue.js", category: "framework" },
  { slug: "nuxt", label: "Nuxt", category: "framework" },
  { slug: "angular", label: "Angular", category: "framework" },
  { slug: "svelte", label: "Svelte", category: "framework" },
  { slug: "sveltekit", label: "SvelteKit", category: "framework" },
  { slug: "nodejs", label: "Node.js", category: "framework" },
  { slug: "express", label: "Express", category: "framework" },
  { slug: "nestjs", label: "NestJS", category: "framework" },
  { slug: "fastapi", label: "FastAPI", category: "framework" },
  { slug: "django", label: "Django", category: "framework" },
  { slug: "flask", label: "Flask", category: "framework" },
  { slug: "spring-boot", label: "Spring Boot", category: "framework" },
  { slug: "laravel", label: "Laravel", category: "framework" },
  { slug: "rails", label: "Ruby on Rails", category: "framework" },
  { slug: "dotnet", label: ".NET", category: "framework" },
  { slug: "aspnet", label: "ASP.NET Core", category: "framework" },
  { slug: "flutter", label: "Flutter", category: "framework" },
  { slug: "react-native", label: "React Native", category: "framework" },
  { slug: "expo", label: "Expo", category: "framework" },
  { slug: "electron", label: "Electron", category: "framework" },
  { slug: "remix", label: "Remix", category: "framework" },
  { slug: "astro", label: "Astro", category: "framework" },
  { slug: "tailwind", label: "Tailwind CSS", category: "framework" },
  { slug: "graphql", label: "GraphQL", category: "framework" },
  { slug: "grpc", label: "gRPC", category: "framework" },
  { slug: "trpc", label: "tRPC", category: "framework" },
];

const databases: Tech[] = [
  { slug: "postgresql", label: "PostgreSQL", category: "database" },
  { slug: "mysql", label: "MySQL", category: "database" },
  { slug: "mongodb", label: "MongoDB", category: "database" },
  { slug: "redis", label: "Redis", category: "database" },
  { slug: "sqlite", label: "SQLite", category: "database" },
  { slug: "elasticsearch", label: "Elasticsearch", category: "database" },
  { slug: "cassandra", label: "Cassandra", category: "database" },
  { slug: "dynamodb", label: "DynamoDB", category: "database" },
  { slug: "oracle", label: "Oracle DB", category: "database" },
  { slug: "sqlserver", label: "SQL Server", category: "database" },
  { slug: "prisma", label: "Prisma", category: "database" },
  { slug: "typeorm", label: "TypeORM", category: "database" },
  { slug: "sequelize", label: "Sequelize", category: "database" },
  { slug: "supabase", label: "Supabase", category: "database" },
  { slug: "firebase", label: "Firebase", category: "database" },
  { slug: "neo4j", label: "Neo4j", category: "database" },
  { slug: "influxdb", label: "InfluxDB", category: "database" },
  { slug: "clickhouse", label: "ClickHouse", category: "database" },
];

const devops: Tech[] = [
  { slug: "docker", label: "Docker", category: "devops" },
  { slug: "kubernetes", label: "Kubernetes", category: "devops" },
  { slug: "git", label: "Git", category: "devops" },
  { slug: "github-actions", label: "GitHub Actions", category: "devops" },
  { slug: "gitlab-ci", label: "GitLab CI", category: "devops" },
  { slug: "jenkins", label: "Jenkins", category: "devops" },
  { slug: "terraform", label: "Terraform", category: "devops" },
  { slug: "ansible", label: "Ansible", category: "devops" },
  { slug: "helm", label: "Helm", category: "devops" },
  { slug: "nginx", label: "Nginx", category: "devops" },
  { slug: "traefik", label: "Traefik", category: "devops" },
  { slug: "aws", label: "AWS", category: "devops" },
  { slug: "azure", label: "Azure", category: "devops" },
  { slug: "gcp", label: "Google Cloud", category: "devops" },
  { slug: "cloudflare", label: "Cloudflare", category: "devops" },
  { slug: "vercel", label: "Vercel", category: "devops" },
  { slug: "netlify", label: "Netlify", category: "devops" },
  { slug: "fly-io", label: "Fly.io", category: "devops" },
  { slug: "railway", label: "Railway", category: "devops" },
  { slug: "render", label: "Render", category: "devops" },
  { slug: "prometheus", label: "Prometheus", category: "devops" },
  { slug: "grafana", label: "Grafana", category: "devops" },
  { slug: "datadog", label: "Datadog", category: "devops" },
  { slug: "sentry", label: "Sentry", category: "devops" },
  { slug: "linux", label: "Linux", category: "devops" },
  { slug: "bash", label: "Bash", category: "devops" },
  { slug: "cicd", label: "CI/CD", category: "devops" },
  { slug: "argocd", label: "ArgoCD", category: "devops" },
  { slug: "istio", label: "Istio", category: "devops" },
  { slug: "rabbitmq", label: "RabbitMQ", category: "devops" },
  { slug: "kafka", label: "Kafka", category: "devops" },
];

const concepts: Tech[] = [
  { slug: "microservices", label: "Microservices", category: "concept" },
  { slug: "rest", label: "REST", category: "concept" },
  { slug: "system-design", label: "System Design", category: "concept" },
  { slug: "clean-architecture", label: "Clean Architecture", category: "concept" },
  { slug: "ddd", label: "Domain-Driven Design", category: "concept" },
  { slug: "solid", label: "SOLID", category: "concept" },
  { slug: "design-patterns", label: "Design Patterns", category: "concept" },
  { slug: "tdd", label: "Test-Driven Development", category: "concept" },
  { slug: "unit-testing", label: "Unit Testing", category: "concept" },
  { slug: "integration-testing", label: "Integration Testing", category: "concept" },
  { slug: "e2e-testing", label: "E2E Testing", category: "concept" },
  { slug: "security", label: "Security", category: "concept" },
  { slug: "owasp", label: "OWASP", category: "concept" },
  { slug: "authentication", label: "Authentication & Authorization", category: "concept" },
  { slug: "oauth", label: "OAuth / OIDC", category: "concept" },
  { slug: "jwt", label: "JWT", category: "concept" },
  { slug: "concurrency", label: "Concurrency", category: "concept" },
  { slug: "async-programming", label: "Async Programming", category: "concept" },
  { slug: "caching", label: "Caching", category: "concept" },
  { slug: "load-balancing", label: "Load Balancing", category: "concept" },
  { slug: "message-queues", label: "Message Queues", category: "concept" },
  { slug: "event-driven", label: "Event-Driven Architecture", category: "concept" },
  { slug: "observability", label: "Observability", category: "concept" },
  { slug: "monitoring", label: "Monitoring", category: "concept" },
  { slug: "logging", label: "Logging", category: "concept" },
  { slug: "tracing", label: "Distributed Tracing", category: "concept" },
  { slug: "performance", label: "Performance Optimization", category: "concept" },
  { slug: "scalability", label: "Scalability", category: "concept" },
  { slug: "reliability", label: "Reliability & SRE", category: "concept" },
  { slug: "devops-culture", label: "DevOps Culture", category: "concept" },
  { slug: "code-review", label: "Code Review", category: "concept" },
  { slug: "refactoring", label: "Refactoring", category: "concept" },
  { slug: "agile", label: "Agile Methodologies", category: "concept" },
  { slug: "technical-debt", label: "Technical Debt", category: "concept" },
  { slug: "api-design", label: "API Design", category: "concept" },
  { slug: "websockets", label: "WebSockets", category: "concept" },
  { slug: "server-sent-events", label: "Server-Sent Events", category: "concept" },
  { slug: "algorithms", label: "Algorithms", category: "concept" },
  { slug: "data-structures", label: "Data Structures", category: "concept" },
  { slug: "sql", label: "SQL", category: "concept" },
  { slug: "nosql", label: "NoSQL", category: "concept" },
  { slug: "orm", label: "ORMS", category: "concept" },
  { slug: "ci-cd-pipelines", label: "CI/CD Pipelines", category: "concept" },
  { slug: "feature-flags", label: "Feature Flags", category: "concept" },
  { slug: "blue-green-deploy", label: "Blue/Green Deployment", category: "concept" },
];

const all: Tech[] = [...languages, ...frameworks, ...databases, ...devops, ...concepts];

async function main() {
  const prisma = new PrismaClient();
  for (const tech of all) {
    await prisma.technology.upsert({
      where: { slug: tech.slug },
      update: { label: tech.label, category: tech.category },
      create: tech,
    });
  }
  const count = await prisma.technology.count();
  console.log(`Seeded ${count} technologies`);
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

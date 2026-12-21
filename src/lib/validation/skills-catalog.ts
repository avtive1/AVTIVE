/**
 * First-party categorized professional skills catalogue (12 core domains).
 * Supports fast client-side search and category browsing while always allowing
 * users to enter custom skills without any external paid API dependency.
 */

export type SkillCategory =
  | "Technology"
  | "Software Development"
  | "Design"
  | "Business"
  | "Sales"
  | "Marketing"
  | "Communication"
  | "Management"
  | "Finance"
  | "Education"
  | "Healthcare"
  | "Operations";

export type SuggestedSkillGroup = {
  category: SkillCategory;
  skills: readonly string[];
};

export const SKILL_CATEGORIES: readonly SkillCategory[] = [
  "Technology",
  "Software Development",
  "Design",
  "Business",
  "Sales",
  "Marketing",
  "Communication",
  "Management",
  "Finance",
  "Education",
  "Healthcare",
  "Operations",
] as const;

export const SUGGESTED_SKILL_GROUPS: readonly SuggestedSkillGroup[] = [
  {
    category: "Technology",
    skills: [
      "Cloud Architecture",
      "Cybersecurity",
      "Data Analytics",
      "Artificial Intelligence",
      "Machine Learning",
      "DevOps",
      "IT Infrastructure",
      "Enterprise Systems",
      "Database Administration",
      "Networking",
    ],
  },
  {
    category: "Software Development",
    skills: [
      "TypeScript",
      "JavaScript",
      "React",
      "Next.js",
      "Node.js",
      "Python",
      "SQL & PostgreSQL",
      "API Design",
      "Mobile Development",
      "Automated Testing",
    ],
  },
  {
    category: "Design",
    skills: [
      "UI/UX Design",
      "Product Design",
      "Design Systems",
      "Brand Identity",
      "Graphic Design",
      "Figma",
      "User Research",
      "Prototyping",
      "Motion Design",
      "Accessibility Design",
    ],
  },
  {
    category: "Business",
    skills: [
      "Business Strategy",
      "Business Development",
      "Partnerships",
      "Market Research",
      "Entrepreneurship",
      "Consulting",
      "Product Strategy",
      "Client Relations",
      "Venture Capital",
      "Contract Negotiation",
    ],
  },
  {
    category: "Sales",
    skills: [
      "B2B Sales",
      "Enterprise Sales",
      "Account Management",
      "Lead Generation",
      "Sales Enablement",
      "CRM Management",
      "Pipeline Management",
      "Solution Selling",
      "Customer Success",
      "Outbound Prospecting",
    ],
  },
  {
    category: "Marketing",
    skills: [
      "Digital Marketing",
      "Content Marketing",
      "SEO & SEM",
      "Growth Marketing",
      "Social Media Strategy",
      "Brand Marketing",
      "Email Marketing",
      "Performance Marketing",
      "Event Marketing",
      "Copywriting",
    ],
  },
  {
    category: "Communication",
    skills: [
      "Public Speaking",
      "Executive Communication",
      "Technical Writing",
      "Public Relations",
      "Stakeholder Alignment",
      "Presentation Design",
      "Storytelling",
      "Cross-Functional Collaboration",
      "Media Relations",
      "Negotiation",
    ],
  },
  {
    category: "Management",
    skills: [
      "Project Management",
      "Product Management",
      "Team Leadership",
      "Agile & Scrum",
      "People Management",
      "Change Management",
      "Program Management",
      "Executive Leadership",
      "Hiring & Recruiting",
      "OKRs & Planning",
    ],
  },
  {
    category: "Finance",
    skills: [
      "Financial Analysis",
      "Accounting",
      "Financial Modeling",
      "Budgeting & Forecasting",
      "Corporate Finance",
      "Risk Management",
      "Investment Strategy",
      "Auditing & Compliance",
      "Tax Advisory",
      "Fundraising",
    ],
  },
  {
    category: "Education",
    skills: [
      "Curriculum Design",
      "Instructional Design",
      "Corporate Training",
      "Coaching & Mentoring",
      "EdTech",
      "Academic Research",
      "Workshop Facilitation",
      "Higher Education",
      "E-Learning",
      "Student Advising",
    ],
  },
  {
    category: "Healthcare",
    skills: [
      "Healthcare Management",
      "Clinical Operations",
      "Digital Health",
      "Patient Care",
      "Medical Research",
      "Public Health",
      "Health Informatics",
      "Biotechnology",
      "Regulatory Compliance",
      "Telemedicine",
    ],
  },
  {
    category: "Operations",
    skills: [
      "Operations Management",
      "Supply Chain Management",
      "Process Optimization",
      "Logistics",
      "Vendor Management",
      "Quality Assurance",
      "Procurement",
      "Inventory Planning",
      "Customer Operations",
      "Business Continuity",
    ],
  },
] as const;

export type CatalogSkillEntry = {
  name: string;
  category: SkillCategory;
};

let cachedFlatCatalog: CatalogSkillEntry[] | null = null;

export function getAllSuggestedSkills(): CatalogSkillEntry[] {
  if (cachedFlatCatalog) return cachedFlatCatalog;
  const list: CatalogSkillEntry[] = [];
  for (const group of SUGGESTED_SKILL_GROUPS) {
    for (const name of group.skills) {
      list.push({ name, category: group.category });
    }
  }
  cachedFlatCatalog = list;
  return list;
}

export function searchSuggestedSkills(
  query: string,
  category: SkillCategory | "All" = "All",
  excludeNames: readonly string[] = []
): CatalogSkillEntry[] {
  const normalizedExcludes = new Set(
    excludeNames.map((n) => n.trim().toLowerCase())
  );
  const q = query.trim().toLowerCase();

  return getAllSuggestedSkills().filter((item) => {
    if (normalizedExcludes.has(item.name.toLowerCase())) return false;
    if (category !== "All" && item.category !== category) return false;
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
  });
}

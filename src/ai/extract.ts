import { Env } from "../types";

interface ExtractedEntity {
  name: string;
  type: string;
  description: string;
}

interface ExtractedRelationship {
  source: string;
  target: string;
  relation: string;
  context: string;
}

export interface ExtractionResult {
  entities: ExtractedEntity[];
  relationships: ExtractedRelationship[];
}

const EXTRACTION_PROMPT = `You are a knowledge graph extraction engine. Given the following text, extract entities and relationships.

Return ONLY valid JSON in this exact format (no markdown, no explanation):
{
  "entities": [
    { "name": "EntityName", "type": "person|project|concept|tool|decision|event", "description": "brief description" }
  ],
  "relationships": [
    { "source": "SourceEntity", "target": "TargetEntity", "relation": "uses|depends_on|contradicts|related_to|created_by|requires|implements|extends", "context": "why this relationship exists" }
  ]
}

Rules:
- Entity types must be one of: person, project, concept, tool, decision, event
- Keep entity names concise and normalized (e.g., "ElevenLabs" not "the ElevenLabs API")
- Extract ALL meaningful entities and relationships
- If no entities or relationships found, return empty arrays

Text to analyze:
`;

export async function extractFromText(ai: Ai, text: string): Promise<ExtractionResult> {
  const response = await ai.run("@cf/meta/llama-3.1-8b-instruct" as keyof AiModels, {
    messages: [
      { role: "user", content: EXTRACTION_PROMPT + text },
    ],
    max_tokens: 1024,
  } as Record<string, unknown>);

  const content = (response as { response?: string }).response ?? "";

  try {
    // Try to find JSON in the response
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return { entities: [], relationships: [] };
    }

    const parsed = JSON.parse(jsonMatch[0]);
    return {
      entities: Array.isArray(parsed.entities) ? parsed.entities : [],
      relationships: Array.isArray(parsed.relationships) ? parsed.relationships : [],
    };
  } catch {
    return { entities: [], relationships: [] };
  }
}

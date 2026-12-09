export interface ParsedLabelResult {
  name: string;
  labelInstructions: string;
  times: string[];
  stock: number | null;
}

export interface AiLabelResponse {
  extracted: ParsedLabelResult;
  mode: 'labelled-mock';
  providerLabel: string;
}

export interface AiSummaryResponse {
  summary: string;
  mode: 'labelled-mock';
  providerLabel: string;
}

function parseLabelDeterministicMock(labelText: string): ParsedLabelResult {
  const cleaned = labelText.replace(/\s+/g, ' ').trim();

  // Extract time patterns like 8:00 AM, 08:30 PM, 20:00
  const timeMatches: string[] = [];
  const amPmRegex = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/gi;
  let match: RegExpExecArray | null;
  while ((match = amPmRegex.exec(cleaned)) !== null) {
    let hour = parseInt(match[1], 10);
    const min = match[2] ? match[2] : '00';
    const meridiem = match[3].toLowerCase();
    if (hour >= 1 && hour <= 12) {
      if (meridiem === 'pm' && hour !== 12) hour += 12;
      if (meridiem === 'am' && hour === 12) hour = 0;
      timeMatches.push(`${String(hour).padStart(2, '0')}:${min}`);
    }
  }

  const time24Regex = /\b([01]?\d|2[0-3]):([0-5]\d)\b(?!\s*(?:am|pm))/gi;
  while ((match = time24Regex.exec(cleaned)) !== null) {
    timeMatches.push(`${String(parseInt(match[1], 10)).padStart(2, '0')}:${match[2]}`);
  }

  if (timeMatches.length === 0) {
    const lower = cleaned.toLowerCase();
    if (lower.includes('twice') || lower.includes('2 times')) {
      timeMatches.push('08:00', '20:00');
    } else if (lower.includes('thrice') || lower.includes('three times')) {
      timeMatches.push('08:00', '14:00', '20:00');
    } else if (lower.includes('bedtime') || lower.includes('night')) {
      timeMatches.push('21:30');
    } else if (lower.includes('evening') || lower.includes('dinner')) {
      timeMatches.push('19:00');
    } else if (lower.includes('lunch') || lower.includes('afternoon')) {
      timeMatches.push('13:30');
    } else {
      timeMatches.push('08:00');
    }
  }

  let stock: number | null = null;
  const qtyMatch = cleaned.match(
    /\b(?:qty|quantity|stock|count|tablets|capsules)[:\s#-]*(\d{1,4})\b/i
  );
  if (qtyMatch) {
    stock = Math.min(9999, parseInt(qtyMatch[1], 10));
  }

  const nameSegment = cleaned.split(/\s+[-—:]\s+|\s+(?:take|use|apply|qty)\b/i)[0] || cleaned;
  const name = nameSegment.trim().slice(0, 140) || 'Prescribed Medicine';

  return {
    name,
    labelInstructions: cleaned.slice(0, 500),
    times: [...new Set(timeMatches)].sort(),
    stock,
  };
}

export async function parsePrescriptionLabelWithAI(
  labelText: string
): Promise<AiLabelResponse> {
  return {
    extracted: parseLabelDeterministicMock(labelText),
    mode: 'labelled-mock',
    providerLabel: 'Labelled Assistive Mock (Deterministic Label Parser)',
  };
}

export async function generateAdherenceSummaryWithAI(summaryInput: {
  patientName: string;
  totalScheduledToday: number;
  takenToday: number;
  skippedToday: number;
  pendingToday: number;
  lowStockMedicines: Array<{ name: string; stock: number }>;
  recentTakenCount: number;
  recentSkippedCount: number;
}): Promise<AiSummaryResponse> {
  const lowStockNote =
    summaryInput.lowStockMedicines.length > 0
      ? ` Low stock alert (<= 5 units): ${summaryInput.lowStockMedicines
          .map((m) => `${m.name} (${m.stock} left)`)
          .join(', ')}.`
      : ' All tracked medicines currently have more than 5 units in stock.';

  const summary = `${summaryInput.patientName} has ${summaryInput.totalScheduledToday} scheduled dose(s) today: ${summaryInput.takenToday} Taken, ${summaryInput.skippedToday} Skipped, and ${summaryInput.pendingToday} Pending. Across recent history, ${summaryInput.recentTakenCount} dose(s) were recorded as Taken and ${summaryInput.recentSkippedCount} as Skipped.${lowStockNote}`;

  return {
    summary,
    mode: 'labelled-mock',
    providerLabel: 'Labelled Assistive Mock (Deterministic Adherence Summary)',
  };
}

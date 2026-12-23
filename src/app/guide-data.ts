export const guide = {
  kind: "Conversation insights",
  input: "TXT, ZIP",
  output: "PNG",
  steps: [
    "Export a WhatsApp conversation without media. Open the text file or ZIP.",
    "Check the date format and explore the busiest hours and longest streaks.",
    "Review the recap card before downloading or sharing it.",
  ],
  question: "Can I keep participants anonymous?",
  answer:
    "Names are hidden by default. Check your card for identifying information before sharing.",
} as const;

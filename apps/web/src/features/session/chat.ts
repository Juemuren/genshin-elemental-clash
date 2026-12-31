export type ChatMessage = {
  id: number;
  seat: number;
  text: string;
  expires: number;
};
export function appendMessage(
  messages: ChatMessage[],
  seat: number,
  text: string,
) {
  const expires = Date.now() + 5000;
  return [
    ...messages.slice(-99),
    { id: (messages.at(-1)?.id ?? 0) + 1, seat, text, expires },
  ];
}

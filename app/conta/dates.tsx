const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo",
});

export const formatAccountTime = (value: string) => dateTime.format(new Date(value));

export function AccountTime({ value }: { value: string }) {
  return <time dateTime={value}>{formatAccountTime(value)}</time>;
}

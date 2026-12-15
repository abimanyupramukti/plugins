const FENCED_CODE = /^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^[ \t]*\1[`~]*[ \t]*$|(?![\s\S]))/gm;
const TRAILING_TABLE = /(?:^[ \t]*\|.*(?:\n|(?![\s\S])))+(?![\s\S])/m;
const CLOSING_QUESTION = /\?[*_"'”’)\]]*$/;

export function endsInQuestion(text: string): boolean {
  const prose = text.replace(FENCED_CODE, "").trimEnd().replace(TRAILING_TABLE, "").trimEnd();
  return CLOSING_QUESTION.test(prose);
}

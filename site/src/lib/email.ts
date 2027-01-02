/** One ordinary address: a name, one @ and a domain with a dot. Commas, brackets and quotes could make mail apps read it as several. */
export const isEmail = (text: string): boolean => /^[^@\s,;:<>()[\]"\\]+@[^@\s,;:<>()[\]"\\]+\.[^@\s,;:<>()[\]"\\]+$/.test(text);

const URL_TOKEN = /(?:https?:\/\/|www\.)\S*/gi

/** Commons' Artist field sometimes holds a bare URL. Never show one as a name: drop URL tokens, else "Unknown author" (the source link stays on the credit). */
export function displayAuthor(author: string): string {
  const name = author.replace(URL_TOKEN, '').replace(/\s+/g, ' ').trim()
  return name || 'Unknown author'
}

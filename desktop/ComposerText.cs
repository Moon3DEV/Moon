using System;
using System.Globalization;
using System.Linq;
// What Discord's message box reports, without needing Discord to check it.
static class ComposerText{
    // Rich-text controls report spacing and zero-width characters for a box that looks empty, and
    // U+FFFC for an object without text. Emoji and punctuation are visible, so they are a message.
    static bool Visible(char c){return !Char.IsWhiteSpace(c)&&!Char.IsControl(c)&&c!='\uFFFC'&&CharUnicodeInfo.GetUnicodeCategory(c)!=UnicodeCategory.Format;}
    static string Key(string value){return new string(value.Normalize().Where(Char.IsLetterOrDigit).Select(Char.ToUpperInvariant).ToArray());}
    public static bool IsEmpty(string draft,string[] placeholders){
        if(!draft.Any(Visible))return true;
        var key=Key(draft);return key.Length>0&&placeholders.Any(s=>Key(s)==key);
    }
}

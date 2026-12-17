using System;
using System.Globalization;
using System.Linq;
using System.Speech.Recognition;
using System.Web.Script.Serialization;

// This process has no network or file inputs. The parent can cancel capture by ending it.
internal static class SophiaVoice {
    static void Emit(object value) { Console.WriteLine(new JavaScriptSerializer().Serialize(value)); Console.Out.Flush(); }
    static int Main(string[] args) {
        Console.OutputEncoding = new System.Text.UTF8Encoding(false);
        try {
            if(args.Length==2&&args[0]=="--fixture")return English.Run(System.IO.Path.GetFullPath(args[1]),-1);
            if(args.Length==2&&args[0]=="--fixture-vosk")return English.Run(System.IO.Path.GetFullPath(args[1]),-1,"vosk");
            if(args.Length==2&&args[0]=="--fixture-parakeet")return English.Run(System.IO.Path.GetFullPath(args[1]),-1,"parakeet");
            if(args.Length==2&&args[0]=="en-offline")return English.Run(null,int.Parse(args[1]));
            if(args.Length==1&&args[0]=="--devices"){Emit(Enumerable.Range(0,NAudio.Wave.WaveIn.DeviceCount).Select(i=>NAudio.Wave.WaveIn.GetCapabilities(i).ProductName).ToArray());return 0;}
            if(args.Length==2 && args[0]=="--media"){ Desktop.Media(args[1]); return 0; }
            if(args.Length==1 && args[0]=="--screen"){ Desktop.Screen(); return 0; }
            var engines = SpeechRecognitionEngine.InstalledRecognizers();
            if (args.Length == 1 && args[0] == "--languages") {
                Emit(engines.Select(r => r.Culture.Name).Distinct().ToArray()); return 0;
            }
            var language = args.Length >= 1 ? args[0] : "";
            var chosen = engines.FirstOrDefault(r => r.Culture.Name.Equals(language, StringComparison.OrdinalIgnoreCase));
            if (language == "") chosen = engines.FirstOrDefault(r => r.Culture.Equals(CultureInfo.CurrentUICulture)) ?? engines.FirstOrDefault();
            if (chosen == null) { Emit(new { error = "Install a Windows speech recognition language in Settings, then reopen Safety." }); return 1; }
            using (var recognizer = new SpeechRecognitionEngine(chosen)) {
                recognizer.MaxAlternates = 4;
                recognizer.EndSilenceTimeout = TimeSpan.FromMilliseconds(900);
                recognizer.EndSilenceTimeoutAmbiguous = TimeSpan.FromMilliseconds(1500);
                recognizer.BabbleTimeout = TimeSpan.FromSeconds(10);
                recognizer.LoadGrammar(new DictationGrammar());
                recognizer.SetInputToDefaultAudioDevice();
                Emit(new { ready = true, language = chosen.Culture.Name });
                var result = recognizer.Recognize(TimeSpan.FromSeconds(12));
                if (result == null) { Emit(new { error = "No clear speech heard. Check your default input device and try again." }); return 1; }
                Emit(new { text = result.Text, confidence = result.Confidence, alternatives = result.Alternates.Select(p => p.Text).Distinct().Take(4).ToArray() });
                return 0;
            }
        } catch(Exception e) { Emit(new { error = args.Length>0 && args[0]=="--media" ? "Windows media session unavailable: "+e.GetBaseException().Message : "Windows could not start this capture. Check device access and try again." }); return 1; }
    }
}

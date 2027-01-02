using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading;
using System.Web.Script.Serialization;
using NAudio.Wave;
internal static class English {
    [DllImport("libvosk", CallingConvention=CallingConvention.Cdecl)] static extern IntPtr vosk_model_new(string path);
    [DllImport("libvosk", CallingConvention=CallingConvention.Cdecl)] static extern void vosk_model_free(IntPtr m);
    [DllImport("libvosk", CallingConvention=CallingConvention.Cdecl)] static extern IntPtr vosk_recognizer_new(IntPtr m,float rate);
    [DllImport("libvosk", CallingConvention=CallingConvention.Cdecl)] static extern void vosk_recognizer_free(IntPtr r);
    [DllImport("libvosk", CallingConvention=CallingConvention.Cdecl)] static extern int vosk_recognizer_accept_waveform(IntPtr r,byte[] audio,int length);
    [DllImport("libvosk", CallingConvention=CallingConvention.Cdecl)] static extern IntPtr vosk_recognizer_result(IntPtr r);
    [DllImport("libvosk", CallingConvention=CallingConvention.Cdecl)] static extern IntPtr vosk_recognizer_final_result(IntPtr r);
    [DllImport("libvosk", CallingConvention=CallingConvention.Cdecl)] static extern void vosk_recognizer_set_max_alternatives(IntPtr r,int count);
    static JavaScriptSerializer json=new JavaScriptSerializer();
    static void Emit(object value){Console.WriteLine(json.Serialize(value));Console.Out.Flush();}
    static string[] Choices(IntPtr result){
        var packet=json.Deserialize<Dictionary<string,object>>(Marshal.PtrToStringAnsi(result));object alternatives;
        if(!packet.TryGetValue("alternatives",out alternatives))return new string[0];
        return ((IEnumerable)alternatives).Cast<Dictionary<string,object>>().Select(p=>Convert.ToString(p["text"]).Trim()).Where(t=>t.Length>0).Distinct().ToArray();
    }
    [DllImport("libvosk",CallingConvention=CallingConvention.Cdecl)] static extern IntPtr vosk_recognizer_partial_result(IntPtr r);
    [DllImport("libvosk",CallingConvention=CallingConvention.Cdecl)] static extern void vosk_recognizer_reset(IntPtr r);
    [DllImport("libvosk",CallingConvention=CallingConvention.Cdecl)] static extern void vosk_recognizer_set_words(IntPtr r,int on);
    // Only hold incomplete command prefixes. A complete command keeps its normal endpoint.
    static bool WaitingForObject(string text){
        return System.Text.RegularExpressions.Regex.IsMatch(text,
            @"^(?:(?:hey )?(?:sophie|sophia|moon) )?(?:(?:can|could|would) you )?(?:please )?(?:(?:open|launch|go to) (?:you ?tube|spotify) (?:and |then |and then )?)?(?:play(?: (?:the |a )?(?:song|music|track|video)(?: called| titled| named)?)?|search for|open|launch|set a timer for)$",
            System.Text.RegularExpressions.RegexOptions.IgnoreCase);
    }
    public static void Devices(){
        var names=new List<string>();
        for(int i=0;i<WaveIn.DeviceCount;i++)names.Add(WaveIn.GetCapabilities(i).ProductName);
        Emit(new{devices=names});
    }
    public static int Listen(int device){
        Directory.SetCurrentDirectory(AppDomain.CurrentDomain.BaseDirectory);
        var model=vosk_model_new("english-model");if(model==IntPtr.Zero)throw new IOException("English model unavailable");
        var rec=vosk_recognizer_new(model,16000);if(rec==IntPtr.Zero){vosk_model_free(model);throw new IOException("Recognizer unavailable");}
        try{
            vosk_recognizer_set_words(rec,1);
            using(var precise=Parakeet.TryOpen())
            using(var audio=new MemoryStream())
            using(var mic=new WaveInEvent())using(var ended=new ManualResetEventSlim(false)){
                var gate=new object();bool paused=false;string last="";Exception failure=null;
                int voiced=0,quiet=0,afterEndpoint=0;bool ending=false,reliable=false;double floor=90;
                string fallback=""; int lastLevel=-1;
                Action reset=()=>{audio.SetLength(0);voiced=quiet=afterEndpoint=0;ending=reliable=false;last=fallback="";vosk_recognizer_reset(rec);};
                mic.DeviceNumber=device;mic.WaveFormat=new WaveFormat(16000,16,1);mic.BufferMilliseconds=60;
                mic.DataAvailable+=(s,e)=>{lock(gate){
                    if(paused)return;
                    try{
                        int samples=e.BytesRecorded/2;
                        double power=0;
                        for(int i=0;i<samples;i++){double value=BitConverter.ToInt16(e.Buffer,2*i);power+=value*value;}
                        double rms=samples>0?Math.Sqrt(power/samples):0;
                        if(voiced==0 || rms<floor*1.6)floor=.95*floor+.05*Math.Min(1500,rms);
                        bool sound=rms>Math.Max(100,floor*2.2);
                        int level=sound?(int)Math.Min(12,Math.Ceiling(3*Math.Log(1+rms/Math.Max(120,floor)))):0;
                        if(level!=lastLevel || level>0){Emit(new{level=level});lastLevel=level;}
                        if(sound){voiced+=samples;quiet=0;}else quiet+=samples;
                        if(ending)afterEndpoint+=samples;
                        if(precise!=null){
                            // Keep a short lead-in during silence and cap every inference at 25 seconds.
                            if(voiced==0 && audio.Length>9600){
                                // Retain the last 240 ms so speech starting near a buffer boundary keeps its onset.
                                Buffer.BlockCopy(audio.GetBuffer(),(int)audio.Length-7680,audio.GetBuffer(),0,7680);
                                audio.SetLength(7680);audio.Position=7680;
                            }
                            audio.Write(e.Buffer,0,e.BytesRecorded);
                        }
                        bool final=vosk_recognizer_accept_waveform(rec,e.Buffer,e.BytesRecorded)>0;
                        var packet=json.Deserialize<Dictionary<string,object>>(Marshal.PtrToStringAnsi(final?vosk_recognizer_result(rec):vosk_recognizer_partial_result(rec)));
                        object valueText;packet.TryGetValue(final?"text":"partial",out valueText);
                        string words=Convert.ToString(valueText).Trim();
                        if(final){
                            last="";
                            if(words.Length>0){
                                last="";
                                fallback=(fallback+" "+words).Trim();ending=true;afterEndpoint=0;
                                object detail;reliable=true;
                                if(packet.TryGetValue("result",out detail)){
                                    var scores=((IEnumerable)detail).Cast<Dictionary<string,object>>().Select(w=>Convert.ToDouble(w["conf"])).ToArray();
                                    reliable=scores.Length==0 || scores.Average()>=0.64;
                                }
                            }
                        }else if(words!=last){
                            last=words;if(words.Length>0){ending=false;afterEndpoint=0;}
                            Emit(new{partial=words});
                        }
                        // Wait through short mid-command pauses. If the small decoder misses an
                        // utterance completely, sustained voice followed by silence still reaches Parakeet.
                        bool waiting=ending && WaitingForObject(fallback);
                        bool complete=precise==null?ending && fallback.Length>0 && (!waiting || afterEndpoint>=14400):
                            (ending && !waiting && (quiet>=12000 || afterEndpoint>=6720))||
                            (voiced>=3200 && quiet>=(waiting?28800:19200))||audio.Length>=800000;
                        if(!complete)return;
                        string transcript=precise==null?"":precise.Transcribe(audio.GetBuffer(),(int)audio.Length);
                        if(transcript.Length==0 && reliable)transcript=fallback;
                        if(transcript.Length==0){Emit(new{unclear=true});reset();return;}
                        lastLevel=0;Emit(new{level=0});paused=true;Emit(new{text=transcript});
                    }catch(Exception ex){failure=ex;ended.Set();}
                }};
                mic.RecordingStopped+=(s,e)=>{failure=e.Exception;ended.Set();};
                mic.StartRecording();Emit(new{ready=true,engine=precise!=null?"Parakeet":"Vosk"});
                var input=new Thread(()=>{string line;while((line=Console.ReadLine())!=null){lock(gate){if(line=="resume"){reset();paused=false;}}}Environment.Exit(0);});
                input.IsBackground=true;input.Start();ended.Wait();if(failure!=null)throw failure;
            }
        }finally{vosk_recognizer_free(rec);vosk_model_free(model);}
        return 0;
    }

    public static int Run(string wav,int device){return Run(wav,device,"auto");}
    public static int Run(string wav,int device,string engine){
        // A relative ASCII model path also works when the user's install path contains Unicode.
        Directory.SetCurrentDirectory(AppDomain.CurrentDomain.BaseDirectory);
        if(wav!=null && engine!="vosk"){
            using(var precise=Parakeet.TryOpen()){
                if(precise!=null){
                    using(var input=new WaveFileReader(wav))using(var pcm=new WaveFormatConversionStream(new WaveFormat(16000,16,1),input))using(var audio=new MemoryStream()){
                        pcm.CopyTo(audio);var text=precise.Transcribe(audio.GetBuffer(),(int)audio.Length);
                        Emit(new{text=text,engine="Parakeet"});return text.Length>0?0:1;
                    }
                }
            }
            if(engine=="parakeet"){Emit(new{error="Parakeet is not installed. Add its local model and matching sherpa-onnx runtime before benchmarking."});return 2;}
        }
        var model=vosk_model_new("english-model");if(model==IntPtr.Zero)throw new IOException("Model unavailable");
        var rec=vosk_recognizer_new(model,16000);if(rec==IntPtr.Zero){vosk_model_free(model);throw new IOException("Recognizer unavailable");}
        try{
            vosk_recognizer_set_max_alternatives(rec,3);string[] choices=new string[0];
            if(wav!=null){
                using(var input=new WaveFileReader(wav))using(var pcm=new WaveFormatConversionStream(new WaveFormat(16000,16,1),input)){
                    var buffer=new byte[3200];int n;
                    var segments=new List<string[]>();
                    while((n=pcm.Read(buffer,0,buffer.Length))>0){
                        if(vosk_recognizer_accept_waveform(rec,buffer,n)>0){
                            var segment=Choices(vosk_recognizer_result(rec));
                            if(segment.Length>0)segments.Add(segment);
                        }
                    }
                    var tail=Choices(vosk_recognizer_final_result(rec));
                    if(tail.Length>0)segments.Add(tail);
                    if(segments.Count>0)choices=Enumerable.Range(0,segments.Max(s=>s.Length))
                        .Select(i=>String.Join(" ",segments.Select(s=>s[i<s.Length?i:0]))).Distinct().ToArray();
                }
            }else{
                using(var done=new ManualResetEventSlim(false))using(var stopped=new ManualResetEventSlim(false))using(var mic=new WaveInEvent()){
                    mic.DeviceNumber=device;mic.WaveFormat=new WaveFormat(16000,16,1);mic.BufferMilliseconds=80;
                    mic.DataAvailable+=(s,e)=>{if(done.IsSet)return;if(vosk_recognizer_accept_waveform(rec,e.Buffer,e.BytesRecorded)>0){choices=Choices(vosk_recognizer_result(rec));if(choices.Length>0)done.Set();}};
                    mic.RecordingStopped+=(s,e)=>{done.Set();stopped.Set();};
                    mic.StartRecording();done.Wait(20000);mic.StopRecording();stopped.Wait();
                }
            }
            if(wav==null && choices.Length==0)choices=Choices(vosk_recognizer_final_result(rec));
            if(choices.Length==0){Emit(new{error="No clear English speech heard. Check your Windows input device and try again."});return 1;}
            Emit(new{text=choices[0],alternatives=choices,engine="Vosk"});return 0;
        }finally{vosk_recognizer_free(rec);vosk_model_free(model);}
    }
}

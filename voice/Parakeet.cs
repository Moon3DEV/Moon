using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;

// Optional offline second pass. Only the third-party ASR files in the user's existing
// installation are read; the model, runtime, and transcripts are never copied.
internal sealed class Parakeet : IDisposable {
    const string Library = "sherpa-onnx-c-api.dll";
    const string ProvidersHash = "3EF52275F70976FD0AC83F6A4E516CAD045622851D5D4CE692F0926333CC8062";
    const string SherpaHash = "2557F6B3828176556D68F418DE1448FF9F8A336DC5D01929EE6FA06C38380D67";
    const string OrtHash = "9AB1E925C610B42410B1EBACC61306436282522221BF3B3C6EA5950D000D44BE";
    const string LegacySherpaHash = "300E0C88400903FC4CFC88BE88A8AE587A24CC658653E0E1FD1C2B8DBBC68557";
    const string LegacyOrtHash = "7F66F939A881BAF4F46A2216496798EDF4A1429878B646D12674AA62F27D8A25";
    IntPtr recognizer;
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    static extern IntPtr LoadLibraryEx(string path,IntPtr file,uint flags);
    [DllImport(Library,CallingConvention=CallingConvention.Cdecl)] static extern IntPtr SherpaOnnxGetVersionStr();
    [DllImport(Library,CallingConvention=CallingConvention.Cdecl)] static extern IntPtr SherpaOnnxCreateOfflineRecognizer(ref Config config);
    [DllImport(Library,CallingConvention=CallingConvention.Cdecl)] static extern void SherpaOnnxDestroyOfflineRecognizer(IntPtr r);
    [DllImport(Library,CallingConvention=CallingConvention.Cdecl)] static extern IntPtr SherpaOnnxCreateOfflineStream(IntPtr r);
    [DllImport(Library,CallingConvention=CallingConvention.Cdecl)] static extern void SherpaOnnxDestroyOfflineStream(IntPtr s);
    [DllImport(Library,CallingConvention=CallingConvention.Cdecl)] static extern void SherpaOnnxAcceptWaveformOffline(IntPtr s,int rate,[In] float[] samples,int count);
    [DllImport(Library,CallingConvention=CallingConvention.Cdecl)] static extern void SherpaOnnxDecodeOfflineStream(IntPtr r,IntPtr s);
    [DllImport(Library,CallingConvention=CallingConvention.Cdecl)] static extern IntPtr SherpaOnnxGetOfflineStreamResult(IntPtr s);
    [DllImport(Library,CallingConvention=CallingConvention.Cdecl)] static extern void SherpaOnnxDestroyOfflineRecognizerResult(IntPtr result);

    // Prefix of the x64 sherpa-onnx 1.13.8 offline recognizer config. Unused model
    // families and decoding options occupy the zero-initialized trailing space.
    [StructLayout(LayoutKind.Sequential, Size=2048)]
    struct Config {
        public int SampleRate, FeatureDim;
        public IntPtr Encoder, Decoder, Joiner, Paraformer, NemoCtc;
        public IntPtr WhisperEncoder, WhisperDecoder, WhisperLanguage, WhisperTask;
        public int WhisperTail, WhisperTokens, WhisperSegments;
        public IntPtr Tdnn, Tokens;
        public int Threads, Debug;
        public IntPtr Provider, ModelType;
    }
    static IntPtr Utf8(string value){
        byte[] bytes=Encoding.UTF8.GetBytes(value+"\0");
        var p=Marshal.AllocHGlobal(bytes.Length);Marshal.Copy(bytes,0,p,bytes.Length);return p;
    }
    static bool LoadVerified(string path,string expected){
        using(var f=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.Read))
        using(var hash=SHA256.Create()){
            if(!BitConverter.ToString(hash.ComputeHash(f)).Replace("-","").Equals(expected,StringComparison.Ordinal))return false;
            return LoadLibraryEx(path,IntPtr.Zero,0x900)!=IntPtr.Zero; // DLL directory plus System32; never search the current directory.
        }
    }
    public static Parakeet TryOpen(){
        string local=Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        string profile=Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        var candidates=new[]{
            new{Model=Path.Combine(local,"Moon","speech","parakeet-v3"),Runtime=Path.Combine(local,"Moon","speech","sherpa-onnx-1.13.8"),Ort=OrtHash,Sherpa=SherpaHash,Providers=ProvidersHash},
            new{Model=Path.Combine(local,"Capri","ears","parakeet-tdt-0.6b-ultra-int8"),Runtime=Path.Combine(local,"Capri","voice","capri-voice-1"),Ort=LegacyOrtHash,Sherpa=LegacySherpaHash,Providers=""},
            new{Model=Path.Combine(profile,"AppData","Local","Capri","ears","parakeet-tdt-0.6b-ultra-int8"),Runtime=Path.Combine(profile,"AppData","Local","Capri","voice","capri-voice-1"),Ort=LegacyOrtHash,Sherpa=LegacySherpaHash,Providers=""}
        };
        foreach(var candidate in candidates){
            string[] values={Path.Combine(candidate.Model,"encoder.int8.onnx"),Path.Combine(candidate.Model,"decoder.int8.onnx"),Path.Combine(candidate.Model,"joiner.int8.onnx"),Path.Combine(candidate.Model,"tokens.txt"),"cpu","nemo_transducer"};
            bool complete=true;for(int i=0;i<4;i++)if(!File.Exists(values[i])){complete=false;break;}
            if(!complete)continue;
            var pointers=new IntPtr[values.Length];
            try{
                if((candidate.Providers.Length>0&&!LoadVerified(Path.Combine(candidate.Runtime,"onnxruntime_providers_shared.dll"),candidate.Providers)) || !LoadVerified(Path.Combine(candidate.Runtime,"onnxruntime.dll"),candidate.Ort) || !LoadVerified(Path.Combine(candidate.Runtime,Library),candidate.Sherpa))continue;
                if(Marshal.PtrToStringAnsi(SherpaOnnxGetVersionStr())!="1.13.8")continue;
                for(int i=0;i<values.Length;i++)pointers[i]=Utf8(values[i]);
                var config=new Config {SampleRate=16000,FeatureDim=80,Encoder=pointers[0],Decoder=pointers[1],Joiner=pointers[2],Tokens=pointers[3],Provider=pointers[4],ModelType=pointers[5],Threads=Math.Min(4,Math.Max(1,Environment.ProcessorCount/2))};
                var r=SherpaOnnxCreateOfflineRecognizer(ref config);
                if(r!=IntPtr.Zero)return new Parakeet{recognizer=r};
            }catch(IOException){}catch(UnauthorizedAccessException){}catch(DllNotFoundException){}catch(EntryPointNotFoundException){}catch(BadImageFormatException){}
            finally{foreach(var p in pointers)if(p!=IntPtr.Zero)Marshal.FreeHGlobal(p);}
        }
        return null;
    }
    public string Transcribe(byte[] pcm,int bytes){
        if(bytes<3200)return "";
        var samples=new float[bytes/2];
        for(int i=0;i<samples.Length;i++)samples[i]=BitConverter.ToInt16(pcm,2*i)/32768f;
        var s=SherpaOnnxCreateOfflineStream(recognizer);if(s==IntPtr.Zero)return "";
        try{
            SherpaOnnxAcceptWaveformOffline(s,16000,samples,samples.Length);SherpaOnnxDecodeOfflineStream(recognizer,s);
            var result=SherpaOnnxGetOfflineStreamResult(s);if(result==IntPtr.Zero)return "";
            try{
                var p=Marshal.ReadIntPtr(result);if(p==IntPtr.Zero)return "";
                int n=0;while(n<65536 && Marshal.ReadByte(p,n)!=0)n++;
                var text=new byte[n];Marshal.Copy(p,text,0,n);return Encoding.UTF8.GetString(text).Trim();
            }finally{SherpaOnnxDestroyOfflineRecognizerResult(result);}
        }finally{SherpaOnnxDestroyOfflineStream(s);}
    }
    public void Dispose(){if(recognizer!=IntPtr.Zero){SherpaOnnxDestroyOfflineRecognizer(recognizer);recognizer=IntPtr.Zero;}}
}

using System;

// Netflix playback and navigation use the isolated Sophia Browser CDP session.
// No window activation, OS keyboard input, or real mouse fallback is permitted.
internal static class Netflix {
    public static void Continue(string profile,string browser){
        dynamic result=Run(profile,browser,"start","",false);
        if(result.state!="done")throw new Exception((string)result.message);
    }
    public static object Run(string profile,string browser,string action,string choice,bool series,string choiceTitle=""){
        return SophiaBrowser.StreamNetflix(profile,browser,action,choice,series,choiceTitle);
    }
}

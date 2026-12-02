// cc-lcd: envia quadros prontos para a tela da bomba do water cooler (ROG Ryujin e outros modelos da ASUS).
//
// Uso:
//   cc-lcd --probe                 mostra se a biblioteca foi encontrada e o que a tela informa (JSON numa linha)
//   cc-lcd --pipe <nome>           conecta ao canal \\.\pipe\<nome> do CleanCode e envia os quadros que chegam
//
// Por que um programa separado: este programa é de 64 bits, como a biblioteca da ASUS (ROGAIOSDK.dll) que vem com o
// AIDA64 atual. As versões antigas do AIDA64 traziam a biblioteca em 32 bits, que um programa de 64 bits não consegue abrir;
// nesse caso, a Ryujin III continua funcionando pelo envio direto (ver Fast). A biblioteca também cria um evento "Global\", e o Windows só deixa um programa de administrador
// fazer isso. Por isso, a tarefa de administrador (cc-lhm) abre este programa quando você liga a tela da bomba.
//
// Segurança: este programa roda como administrador, então ele só carrega a biblioteca de pastas que só um
// administrador consegue alterar (Arquivos de Programas) e só com assinatura digital válida da ASUS ou da FinalWire
// (o fabricante do AIDA64, que distribui a mesma biblioteca). O caminho nunca vem do app.
//
// Formato do canal (o CleanCode é o servidor, este programa é o cliente):
//   app -> helper: "CCLF" (4 bytes), largura (uint16), altura (uint16), tamanho (uint32), pixels RGB888 (tamanho bytes)
//   helper -> app: uma linha JSON por evento: {"ready":...} depois de abrir a tela e {"ack":n,"ok":true,"ms":170} por quadro
//
// Quando o CleanCode fecha, cai ou é encerrado à força, o canal fecha. Este programa então apaga a tela aos poucos, a
// partir do último quadro recebido, e deixa a tela preta. Um vigia encerra o programa se um envio ficar preso por mais de
// 6 segundos (um envio pelo USB que a bomba não aceita pode ficar esperando para sempre). Assim, o CleanCode consegue abrir outro programa da tela, em vez de a bomba ficar parada no último quadro.
//
// Desligar ou reiniciar o Windows: o Windows encerra o CleanCode antes deste programa, e a tela ficava parada no último
// quadro até a bomba perder a energia. Agora este programa recebe o aviso de fim de sessão (SessionEnding) antes de
// todos os outros, segura o Windows por no máximo 3 segundos e apaga a tela aos poucos.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Pipes;
using System.Runtime.InteropServices;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Threading;

static class Program
{
    [DllImport("kernel32", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr LoadLibraryExW(string path, IntPtr file, uint flags);
    [DllImport("kernel32", SetLastError = true)] static extern IntPtr GetProcAddress(IntPtr mod, string name);
    const uint LOAD_WITH_ALTERED_SEARCH_PATH = 0x8;

    [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate int CountFn();
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr CapFn();
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate bool UpdateFn(int index, IntPtr buffer, int length);

    static CountFn count; static CapFn cap; static UpdateFn update;
    static string dllPath;
    const int MaxBytes = 1024 * 1024 * 3;

    static string Esc(string s)
    {
        var b = new StringBuilder();
        foreach (var ch in s ?? "")
        {
            if (ch == '"' || ch == '\\') b.Append('\\').Append(ch);
            else if (ch < 0x20) b.Append("\\u").Append(((int)ch).ToString("x4"));
            else b.Append(ch);
        }
        return b.ToString();
    }

    /// Pastas onde a biblioteca costuma ficar: a do AIDA64 e as do Armoury Crate. Só Arquivos de Programas.
    static IEnumerable<string> Candidates()
    {
        var roots = new[] { Environment.GetEnvironmentVariable("ProgramFiles(x86)"), Environment.GetEnvironmentVariable("ProgramW6432"), Environment.GetEnvironmentVariable("ProgramFiles") };
        foreach (var root in roots)
        {
            if (string.IsNullOrEmpty(root) || !Directory.Exists(root)) continue;
            foreach (var vendor in new[] { "FinalWire", "ASUS" })
            {
                var dir = Path.Combine(root, vendor);
                if (!Directory.Exists(dir)) continue;
                string[] found;
                try { found = Directory.GetFiles(dir, "ROGAIOSDK.dll", SearchOption.AllDirectories); } catch { continue; }
                foreach (var f in found) yield return f;
            }
        }
    }

    static bool UnderProgramFiles(string full)
    {
        foreach (var v in new[] { "ProgramFiles(x86)", "ProgramW6432", "ProgramFiles" })
        {
            var root = Environment.GetEnvironmentVariable(v);
            if (!string.IsNullOrEmpty(root) && full.StartsWith(Path.GetFullPath(root).TrimEnd('\\') + "\\", StringComparison.OrdinalIgnoreCase)) return true;
        }
        return false;
    }

    /// A assinatura digital do arquivo é válida e é da ASUS ou da FinalWire?
    static string Signer(string file)
    {
        try
        {
            var cert = new X509Certificate2(X509Certificate.CreateFromSignedFile(file));
            var chain = new X509Chain();
            chain.ChainPolicy.RevocationMode = X509RevocationMode.NoCheck;
            if (!chain.Build(cert)) return null;
            var subject = cert.Subject;
            if (subject.IndexOf("ASUSTeK", StringComparison.OrdinalIgnoreCase) >= 0 || subject.IndexOf("FinalWire", StringComparison.OrdinalIgnoreCase) >= 0) return cert.GetNameInfo(X509NameType.SimpleName, false);
            return null;
        }
        catch { return null; }
    }

    /// Arquitetura gravada no cabeçalho do arquivo (0x14C para 32 bits, 0x8664 para 64 bits), ou 0 se não deu para ler.
    static int Machine(string file)
    {
        try
        {
            using (var r = new BinaryReader(File.OpenRead(file)))
            {
                r.BaseStream.Seek(0x3C, SeekOrigin.Begin);
                r.BaseStream.Seek(r.ReadInt32() + 4, SeekOrigin.Begin);
                return r.ReadUInt16();
            }
        }
        catch { return 0; }
    }

    static string Load()
    {
        string why = "A biblioteca da tela da ASUS (ROGAIOSDK.dll) não foi encontrada. Ela vem com o AIDA64.";
        foreach (var f in Candidates())
        {
            var full = Path.GetFullPath(f);
            if (!UnderProgramFiles(full)) continue;
            if (Signer(full) == null) { why = "A biblioteca encontrada em " + full + " não tem uma assinatura digital válida da ASUS ou da FinalWire."; continue; }
            // 0x8664 é o código de um arquivo de 64 bits no cabeçalho do Windows (0x14C é o de 32 bits)
            int machine = Machine(full);
            if (machine != 0 && machine != (IntPtr.Size == 8 ? 0x8664 : 0x14C)) { why = "A biblioteca em " + full + " é de " + (machine == 0x14C ? "32" : "64") + " bits, e o programa da tela é de " + (IntPtr.Size * 8) + " bits. Atualize o AIDA64 para a versão mais recente."; continue; }
            var mod = LoadLibraryExW(full, IntPtr.Zero, LOAD_WITH_ALTERED_SEARCH_PATH);
            if (mod == IntPtr.Zero) { why = "O Windows não conseguiu abrir " + full + " (erro " + Marshal.GetLastWin32Error() + ")."; continue; }
            IntPtr a = GetProcAddress(mod, "CheckNumberOfSupportedDevices"), b = GetProcAddress(mod, "GetLCDCapabilityStr"), c = GetProcAddress(mod, "UpdatePanelFromBuffer");
            if (a == IntPtr.Zero || b == IntPtr.Zero || c == IntPtr.Zero) { why = "A biblioteca em " + full + " é de uma versão que não tem as funções da tela."; continue; }
            count = (CountFn)Marshal.GetDelegateForFunctionPointer(a, typeof(CountFn));
            cap = (CapFn)Marshal.GetDelegateForFunctionPointer(b, typeof(CapFn));
            update = (UpdateFn)Marshal.GetDelegateForFunctionPointer(c, typeof(UpdateFn));
            dllPath = full;
            return null;
        }
        return why;
    }

    static bool IsAdmin()
    {
        try { return new System.Security.Principal.WindowsPrincipal(System.Security.Principal.WindowsIdentity.GetCurrent()).IsInRole(System.Security.Principal.WindowsBuiltInRole.Administrator); } catch { return false; }
    }

    /// Estado da tela em JSON: biblioteca, aparelhos e o XML que a biblioteca devolve (nome, formato, largura e altura).
    static string Status()
    {
        var err = update != null ? null : Load();
        // sem a biblioteca da ASUS (sem AIDA64 e sem Armoury Crate), a Ryujin III ainda funciona pelo envio direto (ver Fast):
        // ela usa só drivers da Microsoft. Nesse caso, a tela é informada pelo próprio USB.
        if (err != null && Fast.Present())
            return "{\"ready\":true,\"admin\":" + (IsAdmin() ? "true" : "false") + ",\"dll\":\"\",\"devices\":1,\"cap\":\"" +
                Esc("<device key=\"ROG RYUJIN III\"><Index>0</Index><format>RGB888</format><width>320</width><height>240</height></device>") + "\"}";
        if (err != null) return "{\"ready\":false,\"admin\":" + (IsAdmin() ? "true" : "false") + ",\"error\":\"" + Esc(err) + "\"}";
        int n = 0; string xml = "";
        try { n = count(); } catch (Exception e) { return "{\"ready\":false,\"dll\":\"" + Esc(dllPath) + "\",\"error\":\"" + Esc("A biblioteca falhou ao procurar a tela: " + e.Message) + "\"}"; }
        try { var p = cap(); if (p != IntPtr.Zero) xml = Marshal.PtrToStringAnsi(p); } catch { /* */ }
        return "{\"ready\":" + (n > 0 ? "true" : "false") + ",\"admin\":" + (IsAdmin() ? "true" : "false") + ",\"dll\":\"" + Esc(dllPath) + "\",\"devices\":" + n + ",\"cap\":\"" + Esc(xml) + "\"" +
            (n > 0 ? "" : ",\"error\":\"" + Esc("A biblioteca não encontrou nenhuma tela de bomba conectada.") + "\"") + "}";
    }

    static void ReadExact(Stream s, byte[] buf, int len)
    {
        int got = 0;
        while (got < len) { int r = s.Read(buf, got, len - got); if (r <= 0) throw new EndOfStreamException(); got += r; }
    }

    static bool AppRunning()
    {
        try { return Process.GetProcessesByName("CleanCode").Length > 0 || Process.GetProcessesByName("electron").Length > 0; } catch { return true; }
    }

    [DllImport("kernel32")] static extern bool SetProcessShutdownParameters(uint level, uint flags);

    /// Uma tela só fala com a bomba por vez: o envio normal e o apagamento do fim de sessão usam esta trava.
    static readonly object sendLock = new object();
    /// Cópia do último quadro enviado (para apagar aos poucos no fim de sessão) e a via usada nele.
    static byte[] lastFrame; static int lastLen; static bool lastFast;
    /// O Windows está desligando: nenhum quadro novo entra, e o apagamento termina antes de o processo fechar.
    static volatile bool ending;
    static readonly ManualResetEvent faded = new ManualResetEvent(false);

    /// Apaga a tela aos poucos quando o Windows avisa que vai desligar, reiniciar ou sair da conta.
    static void WatchSessionEnd()
    {
        // 0x3FF: este processo é avisado e encerrado antes dos outros (o CleanCode fecha depois)
        try { SetProcessShutdownParameters(0x3FF, 0); } catch { }
        Microsoft.Win32.SystemEvents.SessionEnding += (s, e) =>
        {
            if (ending) return;
            ending = true;
            new Thread(() =>
            {
                try { lock (sendLock) { if (lastFrame != null) FadeOut(lastFrame, lastLen, lastFast); } }
                catch { }
                finally { faded.Set(); }
            }) { IsBackground = true }.Start();
        };
        // o Windows encerra o processo logo depois deste aviso: espera o apagamento terminar (no máximo 3 segundos)
        Microsoft.Win32.SystemEvents.SessionEnded += (s, e) => { faded.WaitOne(3000); };
    }

    /// Quando o envio do quadro atual começou (0: nenhum envio em andamento).
    static long busySince;
    /// Vigia: se um envio passar de 6 segundos, a conexão USB travou. O programa fecha, e o CleanCode abre outro.
    static void StartWatchdog()
    {
        var t = new Thread(() =>
        {
            while (true)
            {
                Thread.Sleep(500);
                long b = Interlocked.Read(ref busySince);
                if (b != 0 && Stopwatch.GetTimestamp() - b > Stopwatch.Frequency * 6) Environment.Exit(10);
            }
        }) { IsBackground = true };
        t.Start();
    }

    /// Envia um quadro pela via disponível (envio direto ou biblioteca da ASUS), com o vigia ligado.
    static bool SendFrame(byte[] frame, int len, bool fast)
    {
        Interlocked.Exchange(ref busySince, Stopwatch.GetTimestamp());
        try
        {
            if (fast) return Fast.Send(frame, len);
            if (update == null) return false;
            var h = GCHandle.Alloc(frame, GCHandleType.Pinned);
            try { return update(0, h.AddrOfPinnedObject(), len); }
            catch { return false; }
            finally { h.Free(); }
        }
        finally { Interlocked.Exchange(ref busySince, 0); }
    }

    /// Apaga a tela aos poucos a partir do último quadro (uns 1,5 segundo) e termina com um quadro preto.
    /// Se o último quadro já estava preto (o CleanCode apagou a tela antes de fechar), envia só o preto.
    static void FadeOut(byte[] last, int len, bool fast)
    {
        if (len <= 0 || (!fast && update == null)) return;
        bool lit = false;
        for (int i = 0; i < len && !lit; i += 7) if (last[i] > 6) lit = true;
        if (lit)
        {
            var buf = new byte[len];
            var w = Stopwatch.StartNew();
            const int Ms = 1500;
            while (w.ElapsedMilliseconds < Ms)
            {
                double k = 1.0 - (double)w.ElapsedMilliseconds / Ms;
                k = k * k; // a luz cai mais devagar no fim, como um fade de vídeo
                int m = (int)(k * 256);
                for (int i = 0; i < len; i++) buf[i] = (byte)((last[i] * m) >> 8);
                if (!SendFrame(buf, len, fast)) break;
                if (!fast) Thread.Sleep(10);
            }
        }
        SendFrame(new byte[len], len, fast);
    }

    static int Main(string[] args)
    {
        var stdout = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)) { AutoFlush = true };
        if (Array.IndexOf(args, "--probe") >= 0)
        {
            // a consulta nunca pode ficar presa: depois de 8 segundos, o processo fecha sozinho e solta a bomba
            var guard = new Thread(() => { Thread.Sleep(8000); Environment.Exit(9); }) { IsBackground = true };
            guard.Start();
            stdout.WriteLine(Status());
            return 0;
        }
        if (Array.IndexOf(args, "--holder") >= 0) { stdout.WriteLine(Holder.Describe()); return 0; }
        int pi = Array.IndexOf(args, "--pipe");
        if (pi < 0 || pi + 1 >= args.Length) { stdout.WriteLine("{\"error\":\"uso: cc-lcd --probe | --pipe <nome> [--serve]\"}"); return 2; }
        StartWatchdog();
        WatchSessionEnd();
        var name = args[pi + 1];
        // só letras, números e hífen no nome do canal
        foreach (var ch in name) if (!char.IsLetterOrDigit(ch) && ch != '-') return 2;

        // modo tarefa (--serve): espera o app abrir o canal, atende enquanto ele estiver aberto e volta a esperar.
        // Fecha quando o CleanCode não está mais aberto (duas checagens seguidas), como o helper dos sensores.
        if (Array.IndexOf(args, "--serve") >= 0)
        {
            // versão nova no CleanCode instalado: troca a cópia e abre de novo (ver SelfUpdate)
            if (SelfUpdate.Run(args, "cc-lcd", "cc-lcd.exe")) return 0;
            // uma cópia só: duas cópias disputavam o mesmo canal e a mesma biblioteca
            bool first;
            var single = new Mutex(true, @"Global\CleanCodeLcdHelper", out first);
            if (!first) return 0;
            GC.KeepAlive(single);
            int missing = 0;
            var started = Stopwatch.StartNew();
            while (true)
            {
                Serve(name, 3000);
                if (started.Elapsed.TotalSeconds > 30) { missing = AppRunning() ? 0 : missing + 1; if (missing >= 2) return 0; }
                Thread.Sleep(1000);
            }
        }
        return Serve(name, 10000);
    }

    /// O canal com o app fechou: apaga a tela aos poucos (no fim de sessão, o apagamento do Windows já cuida disso).
    static void EndFade(byte[] frame, bool fast)
    {
        if (ending) { faded.WaitOne(3000); Fast.Close(); return; }
        lock (sendLock) { FadeOut(frame, frame.Length, fast); }
        Fast.Close();
    }

    static int Serve(string name, int connectTimeout)
    {
        using (var pipe = new NamedPipeClientStream(".", name, PipeDirection.InOut))
        {
            try { pipe.Connect(connectTimeout); } catch { return 3; }
            var w = new StreamWriter(pipe, new UTF8Encoding(false)) { AutoFlush = true, NewLine = "\n" };
            var status = Status();
            try { w.WriteLine(status); } catch { return 0; }
            // Ryujin III: envio direto (uns 30 quadros por segundo); a biblioteca da ASUS fica de reserva (ver Fast)
            bool fast = Fast.Open();
            int fastFails = 0;
            if (update == null && !fast) return 4;

            var head = new byte[12];
            var frame = new byte[320 * 240 * 3];
            long n = 0;
            int fails = 0;
            try
            {
                while (true)
                {
                    ReadExact(pipe, head, 12);
                    // pedido de reinício ("CCRS"): diz quem segura a tela e, se o byte 4 for 1 e o dono for o asus_framework
                    // do Armoury Crate, encerra esse processo. Depois fecha, e o CleanCode abre outro programa da tela do zero.
                    if (head[0] == 'C' && head[1] == 'C' && head[2] == 'R' && head[3] == 'S')
                    {
                        string holder = Holder.Describe();
                        string ended = "";
                        if (head[4] == 1) ended = Holder.EndAsusFramework();
                        // outras cópias do programa da tela (por exemplo, uma consulta que travou) também seguram a bomba
                        int me = Process.GetCurrentProcess().Id;
                        foreach (var other in Process.GetProcessesByName("cc-lcd"))
                        {
                            if (other.Id == me) continue;
                            try { other.Kill(); other.WaitForExit(2000); } catch { }
                        }
                        try { w.WriteLine("{\"restart\":true,\"holder\":\"" + Esc(holder) + "\",\"ended\":\"" + Esc(ended) + "\"}"); } catch { }
                        Thread.Sleep(300);
                        Environment.Exit(8);
                    }
                    // pergunta de quem segura a tela ("CCWH"), sem mudar nada
                    if (head[0] == 'C' && head[1] == 'C' && head[2] == 'W' && head[3] == 'H')
                    {
                        w.WriteLine("{\"holder\":\"" + Esc(Holder.Describe()) + "\"}");
                        continue;
                    }
                    if (head[0] != 'C' || head[1] != 'C' || head[2] != 'L' || head[3] != 'F') return 5;
                    int len = BitConverter.ToInt32(head, 8);
                    if (len <= 0 || len > MaxBytes) return 6;
                    if (frame.Length != len) frame = new byte[len];
                    ReadExact(pipe, frame, len);
                    var sw = Stopwatch.StartNew();
                    bool ok;
                    lock (sendLock)
                    {
                        // fim de sessão: o apagamento cuida da tela; o quadro só é confirmado
                        if (ending) ok = true;
                        else
                        {
                            ok = SendFrame(frame, len, fast);
                            if (ok)
                            {
                                if (lastFrame == null || lastFrame.Length != len) lastFrame = new byte[len];
                                Buffer.BlockCopy(frame, 0, lastFrame, 0, len); lastLen = len; lastFast = fast;
                            }
                        }
                    }
                    if (fast)
                    {
                        fastFails = ok ? 0 : fastFails + 1;
                        // o envio direto falhou várias vezes seguidas: volta para a biblioteca da ASUS, se ela existir
                        if (fastFails >= 10 && update != null) { fast = false; Fast.Close(); }
                    }
                    n++;
                    fails = ok ? 0 : fails + 1;
                    // na recusa, o motivo vai junto, para o CleanCode mostrar o que aconteceu de verdade
                    string why = ok ? "" : ",\"err\":\"" + Esc(fast ? Fast.LastError : "a biblioteca da ASUS recusou o quadro") + "\"";
                    w.WriteLine("{\"ack\":" + n + ",\"ok\":" + (ok ? "true" : "false") + ",\"ms\":" + sw.ElapsedMilliseconds + ",\"fast\":" + (fast ? "true" : "false") + why + "}");
                    // falha (por exemplo, o Armoury Crate ou o AIDA64 estão usando a tela): espera um pouco antes do próximo quadro
                    if (!ok) Thread.Sleep(fast ? 100 : 500);
                    // 30 falhas seguidas (uns 15 segundos): a biblioteca só abre a conexão USB uma vez, quando começa. Se ela abriu
                    // enquanto outro programa da ASUS segurava a bomba, a conexão fica inválida para sempre. O programa fecha, e o
                    // CleanCode abre outro em até 8 segundos, com a biblioteca começando do zero.
                    if (fails >= 30) Environment.Exit(7);
                }
            }
            // o CleanCode fechou, desligou o envio, caiu ou foi encerrado: apaga a tela aos poucos, em vez de deixar a última
            // imagem parada
            catch (EndOfStreamException) { EndFade(frame, fast); return 0; }
            catch (IOException) { EndFade(frame, fast); return 0; }
        }
    }
}

/// Descobre qual processo é dono do bloqueio da ASUS (Global\AIOFanFWUpdate). Enquanto outro processo for dono, a
/// biblioteca recusa todos os quadros. Só lê a tabela de handles do Windows; o único caso em que muda algo é
/// EndAsusFramework, que só roda quando você pede pelo botão "Reiniciar a tela da bomba".
static class Holder
{
    [DllImport("ntdll")] static extern int NtQuerySystemInformation(int c, IntPtr b, int l, out int r);
    [DllImport("ntdll")] static extern int NtQueryObject(IntPtr h, int c, IntPtr b, int l, out int r);
    [DllImport("ntdll")] static extern int NtQueryMutant(IntPtr h, int c, IntPtr b, int l, out int r);
    [DllImport("kernel32", SetLastError = true)] static extern IntPtr OpenProcess(uint a, bool i, int pid);
    [DllImport("kernel32", SetLastError = true)] static extern bool DuplicateHandle(IntPtr sp, IntPtr sh, IntPtr tp, out IntPtr th, uint a, bool i, uint o);
    [DllImport("kernel32")] static extern IntPtr GetCurrentProcess();
    [DllImport("kernel32")] static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr OpenMutexW(uint a, bool i, string n);
    [StructLayout(LayoutKind.Sequential)] struct Entry { public IntPtr Object; public IntPtr Pid; public IntPtr Handle; public uint Access; public ushort Back; public ushort Type; public uint Attr; public uint Res; }

    /// PID do processo dono do bloqueio, ou 0 se ninguém for dono (ou se não deu para ler).
    public static int OwnerPid()
    {
        IntPtr mine = OpenMutexW(0x00100001, false, @"Global\AIOFanFWUpdate"); // esperar e consultar o estado
        if (mine == IntPtr.Zero) return 0;
        IntPtr buf = IntPtr.Zero, info = Marshal.AllocHGlobal(64);
        try
        {
            // a consulta do dono responde com qualquer handle do mesmo objeto, inclusive o nosso
            int ret;
            if (NtQueryMutant(mine, 1, info, 64, out ret) == 0) return (int)Marshal.ReadIntPtr(info).ToInt64();
            return 0;
        }
        finally { Marshal.FreeHGlobal(info); if (buf != IntPtr.Zero) Marshal.FreeHGlobal(buf); CloseHandle(mine); }
    }

    /// Texto curto: "asus_framework (PID 1234)", "livre" ou "desconhecido".
    public static string Describe()
    {
        try
        {
            int pid = OwnerPid();
            if (pid <= 0) return StuckByAsus() ? "asus_framework (a trava está presa)" : "livre";
            if (pid == Process.GetCurrentProcess().Id) return "cc-lcd";
            try { return Process.GetProcessById(pid).ProcessName + " (PID " + pid + ")"; } catch { return "PID " + pid; }
        }
        catch { return "desconhecido"; }
    }

    /// A trava ficou presa por mais de 1,5 segundo (um quadro leva bem menos) e o asus_framework está aberto?
    /// Usado quando o Windows não informa o dono da trava.
    static bool StuckByAsus()
    {
        if (Process.GetProcessesByName("asus_framework").Length == 0) return false;
        try
        {
            var m = Mutex.OpenExisting(@"Global\AIOFanFWUpdate");
            bool got;
            try { got = m.WaitOne(1500); } catch (AbandonedMutexException) { got = true; }
            if (got) { m.ReleaseMutex(); return false; }
            return true;
        }
        catch { return false; }
    }

    /// Encerra o asus_framework do Armoury Crate, mas só se ele for o dono do bloqueio. Nenhum outro processo é encerrado.
    public static string EndAsusFramework()
    {
        try
        {
            int pid = OwnerPid();
            if (pid <= 0)
            {
                if (!StuckByAsus()) return "";
                foreach (var a in Process.GetProcessesByName("asus_framework")) { try { a.Kill(); a.WaitForExit(3000); } catch { } }
                return "asus_framework";
            }
            var p = Process.GetProcessById(pid);
            if (!string.Equals(p.ProcessName, "asus_framework", StringComparison.OrdinalIgnoreCase)) return "";
            p.Kill();
            p.WaitForExit(3000);
            return "asus_framework";
        }
        catch { return ""; }
    }
}

/// Atualização sozinha da cópia que roda pela tarefa agendada. A tarefa roda a cópia de Arquivos de Programas\CleanCode Helpers.
/// Quando o CleanCode instalado traz uma versão diferente deste programa (em Arquivos de Programas\CleanCode\resources), a cópia
/// se troca pela versão nova e abre de novo, sem pedir a varredura nem a permissão de administrador outra vez.
/// Só copia de uma pasta que nenhum usuário comum consegue alterar: se a pasta ou o arquivo de origem aceitarem gravação por
/// usuários comuns, a cópia não acontece.
static class SelfUpdate
{
    static string Hash(string f)
    {
        using (var s = System.Security.Cryptography.SHA256.Create())
        using (var fs = File.OpenRead(f)) return BitConverter.ToString(s.ComputeHash(fs));
    }

    static bool UserWritable(System.Security.AccessControl.FileSystemSecurity sec)
    {
        var weak = new[] { "S-1-1-0", "S-1-5-11", "S-1-5-32-545", "S-1-5-4" }; // Todos, Usuários autenticados, Usuários, Interativo
        var write = System.Security.AccessControl.FileSystemRights.WriteData | System.Security.AccessControl.FileSystemRights.AppendData
            | System.Security.AccessControl.FileSystemRights.Delete | System.Security.AccessControl.FileSystemRights.ChangePermissions
            | System.Security.AccessControl.FileSystemRights.TakeOwnership | System.Security.AccessControl.FileSystemRights.WriteAttributes;
        foreach (System.Security.AccessControl.FileSystemAccessRule r in sec.GetAccessRules(true, true, typeof(System.Security.Principal.SecurityIdentifier)))
        {
            if (r.AccessControlType != System.Security.AccessControl.AccessControlType.Allow) continue;
            if (Array.IndexOf(weak, r.IdentityReference.Value) < 0) continue;
            if ((r.FileSystemRights & write) != 0) return true;
        }
        return false;
    }

    static string Quote(string a) { return a.Length > 0 && a.IndexOfAny(new[] { ' ', '\t', '"' }) < 0 ? a : "\"" + a.Replace("\"", "\\\"") + "\""; }

    /// Devolve true quando a versão nova foi copiada e aberta. Nesse caso, quem chamou deve fechar.
    public static bool Run(string[] args, string sub, string exeName)
    {
        string me = null, old = null;
        try
        {
            me = Process.GetCurrentProcess().MainModule.FileName;
            string dir = Path.GetDirectoryName(me);
            string pf = Environment.GetEnvironmentVariable("ProgramW6432") ?? Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
            // sobras de uma troca anterior
            foreach (var f in Directory.GetFiles(dir, "*.old-*", SearchOption.AllDirectories)) { try { File.Delete(f); } catch { } }
            if (!dir.StartsWith(Path.Combine(pf, "CleanCode Helpers") + "\\", StringComparison.OrdinalIgnoreCase)) return false;
            string srcDir = Path.Combine(Path.Combine(Path.Combine(pf, "CleanCode"), "resources"), sub);
            string src = Path.Combine(srcDir, exeName);
            if (!File.Exists(src) || Hash(src) == Hash(me)) return false;
            if (UserWritable(Directory.GetAccessControl(srcDir)) || UserWritable(File.GetAccessControl(src))) return false;
            string tag = ".old-" + Guid.NewGuid().ToString("N").Substring(0, 8);
            old = me + tag;
            File.Move(me, old); // o Windows deixa renomear um programa aberto
            foreach (var f in Directory.GetFiles(srcDir, "*", SearchOption.AllDirectories))
            {
                string to = Path.Combine(dir, f.Substring(srcDir.Length).TrimStart('\\'));
                Directory.CreateDirectory(Path.GetDirectoryName(to));
                try { File.Copy(f, to, true); }
                catch (IOException) { File.Move(to, to + tag); File.Copy(f, to, true); } // arquivo em uso por esta cópia
            }
            var parts = new List<string>();
            foreach (var a in args) parts.Add(Quote(a));
            Process.Start(new ProcessStartInfo(me, string.Join(" ", parts.ToArray())) { UseShellExecute = false, WorkingDirectory = dir });
            return true;
        }
        catch
        {
            // não deu certo: volta a cópia antiga para o lugar, se ela saiu de lá
            try { if (old != null && File.Exists(old) && !File.Exists(me)) File.Move(old, me); } catch { }
            return false;
        }
    }
}

/// Envio direto para a ROG Ryujin III (firmware S750), sem a biblioteca da ASUS. Chega a uns 30 quadros por segundo.
/// A bomba tem dois canais USB: um de comandos (HID, interface 1, relatórios de 65 bytes que começam com EC) e um rápido
/// de imagens (WinUSB, interface 0, USB High Speed). Depois de cada quadro, a bomba sai do modo ao vivo. Por isso, cada
/// quadro repete a mesma conversa, sempre esperando a resposta de cada passo:
///   EC 51 20 00 00          liga o modo ao vivo          -> resposta EC 51
///   EC 7F 03 <tamanho>      avisa o tamanho do quadro    -> resposta EC 7F
///   <tamanho bytes>         o quadro (BGR, 320 x 240)    -> aviso EE 20 quando a bomba termina
/// Sem esperar essas respostas, a bomba cancela o quadro seguinte. A biblioteca da ASUS faz a mesma conversa com esperas
/// fixas e chega só a uns 6 quadros por segundo. Cada quadro segura a trava Global\AIOFanFWUpdate, a mesma que o Armoury
/// Crate e a biblioteca da ASUS respeitam, para nenhum outro programa falar com a bomba no meio de um quadro.
static class Fast
{
    [StructLayout(LayoutKind.Sequential)] struct IfData { public int cbSize; public Guid g; public int flags; public IntPtr reserved; }
    [StructLayout(LayoutKind.Sequential)] struct Pipe { public int type; public byte id; public ushort maxPacket; public byte interval; }
    [DllImport("setupapi.dll", SetLastError = true)] static extern IntPtr SetupDiGetClassDevs(ref Guid g, IntPtr e, IntPtr h, int f);
    [DllImport("setupapi.dll", SetLastError = true)] static extern bool SetupDiEnumDeviceInterfaces(IntPtr s, IntPtr d, ref Guid g, int i, ref IfData o);
    [DllImport("setupapi.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool SetupDiGetDeviceInterfaceDetail(IntPtr s, ref IfData d, IntPtr detail, int size, out int req, IntPtr info);
    [DllImport("setupapi.dll")] static extern bool SetupDiDestroyDeviceInfoList(IntPtr s);
    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern Microsoft.Win32.SafeHandles.SafeFileHandle CreateFile(string n, uint a, uint s, IntPtr sa, uint c, uint f, IntPtr t);
    [DllImport("winusb.dll", SetLastError = true)] static extern bool WinUsb_Initialize(Microsoft.Win32.SafeHandles.SafeFileHandle h, out IntPtr w);
    [DllImport("winusb.dll", SetLastError = true)] static extern bool WinUsb_Free(IntPtr w);
    [DllImport("winusb.dll", SetLastError = true)] static extern bool WinUsb_QueryPipe(IntPtr w, byte alt, byte idx, out Pipe p);
    [DllImport("winusb.dll", SetLastError = true)] static extern bool WinUsb_WritePipe(IntPtr w, byte pipe, byte[] buf, int len, out int sent, IntPtr ov);

    static readonly Guid HidGuid = new Guid("4D1E55B2-F16F-11CF-88CB-001111000030");
    static readonly Guid UsbGuid = new Guid("7CE0CDDA-29CD-44BC-B15B-CA6EF95EFC09");
    static Microsoft.Win32.SafeHandles.SafeFileHandle usbFile;
    static IntPtr usb = IntPtr.Zero;
    static byte outPipe;
    static FileStream hid;
    static Thread reader;
    static readonly System.Collections.Concurrent.BlockingCollection<byte[]> replies = new System.Collections.Concurrent.BlockingCollection<byte[]>();
    static Mutex asusLock;
    public static string LastError = "";

    static string FindPath(Guid g, string must)
    {
        IntPtr set = SetupDiGetClassDevs(ref g, IntPtr.Zero, IntPtr.Zero, 0x12);
        if (set == new IntPtr(-1)) return null;
        try
        {
            for (int i = 0; i < 512; i++)
            {
                var d = new IfData(); d.cbSize = Marshal.SizeOf(typeof(IfData));
                if (!SetupDiEnumDeviceInterfaces(set, IntPtr.Zero, ref g, i, ref d)) return null;
                int req; SetupDiGetDeviceInterfaceDetail(set, ref d, IntPtr.Zero, 0, out req, IntPtr.Zero);
                if (req <= 0) continue;
                IntPtr buf = Marshal.AllocHGlobal(req);
                try
                {
                    Marshal.WriteInt32(buf, IntPtr.Size == 8 ? 8 : 6);
                    if (!SetupDiGetDeviceInterfaceDetail(set, ref d, buf, req, out req, IntPtr.Zero)) continue;
                    string p = Marshal.PtrToStringUni(new IntPtr(buf.ToInt64() + 4));
                    if (p != null && p.ToLowerInvariant().Contains(must)) return p;
                }
                finally { Marshal.FreeHGlobal(buf); }
            }
            return null;
        }
        finally { SetupDiDestroyDeviceInfoList(set); }
    }

    /// A bomba tem os dois canais? (só procura, não abre nada)
    public static bool Present()
    {
        return FindPath(HidGuid, "vid_0b05&pid_1ada&mi_01") != null && FindPath(UsbGuid, "vid_0b05&pid_1ada&mi_00") != null;
    }

    public static bool Open()
    {
        Close();
        try
        {
            string hp = FindPath(HidGuid, "vid_0b05&pid_1ada&mi_01"), up = FindPath(UsbGuid, "vid_0b05&pid_1ada&mi_00");
            if (hp == null || up == null) { LastError = "a Ryujin III não foi encontrada no USB"; return false; }
            var hh = CreateFile(hp, 0xC0000000, 3, IntPtr.Zero, 3, 0x40000000, IntPtr.Zero);
            if (hh.IsInvalid) { LastError = "o canal de comandos não abriu (erro " + Marshal.GetLastWin32Error() + ")"; return false; }
            hid = new FileStream(hh, FileAccess.ReadWrite, 65, true);
            usbFile = CreateFile(up, 0xC0000000, 3, IntPtr.Zero, 3, 0x40000080, IntPtr.Zero);
            if (usbFile.IsInvalid || !WinUsb_Initialize(usbFile, out usb)) { LastError = "o canal de imagens não abriu (erro " + Marshal.GetLastWin32Error() + ")"; Close(); return false; }
            outPipe = 0;
            for (byte i = 0; i < 8; i++) { Pipe p; if (!WinUsb_QueryPipe(usb, 0, i, out p)) break; if (p.type == 2 && (p.id & 0x80) == 0) { outPipe = p.id; break; } }
            if (outPipe == 0) { LastError = "o canal de imagens não tem saída"; Close(); return false; }
            var stream = hid;
            reader = new Thread(() =>
            {
                var b = new byte[65];
                try { while (true) { int r = stream.Read(b, 0, 65); if (r <= 0) break; var c = new byte[r]; Array.Copy(b, c, r); replies.Add(c); } } catch { }
            }) { IsBackground = true };
            reader.Start();
            if (asusLock == null) asusLock = new Mutex(false, @"Global\AIOFanFWUpdate");
            return true;
        }
        catch (Exception e) { LastError = e.Message; Close(); return false; }
    }

    public static void Close()
    {
        try { if (usb != IntPtr.Zero) WinUsb_Free(usb); } catch { }
        usb = IntPtr.Zero;
        try { if (usbFile != null) usbFile.Dispose(); } catch { }
        usbFile = null;
        try { if (hid != null) hid.Dispose(); } catch { }
        hid = null;
        byte[] x; while (replies.TryTake(out x)) { }
        announced = false; live = false;
    }

    static void Cmd(params byte[] c)
    {
        var b = new byte[65]; Array.Copy(c, b, c.Length);
        hid.Write(b, 0, 65); hid.Flush();
    }

    static bool WaitFor(byte a, byte b, int ms)
    {
        var w = Stopwatch.StartNew();
        while (w.ElapsedMilliseconds < ms)
        {
            byte[] r;
            if (!replies.TryTake(out r, (int)Math.Max(1, ms - w.ElapsedMilliseconds))) return false;
            if (r.Length > 1 && r[0] == a && r[1] == b) return true;
        }
        return false;
    }

    /// Envia um quadro. Devolve false se a bomba recusou (o canal é fechado e abre de novo no próximo quadro).
    public static bool Send(byte[] frame, int len)
    {
        if (hid == null && !Open()) return false;
        bool locked = false;
        try
        {
            try { locked = asusLock.WaitOne(250); } catch (AbandonedMutexException) { locked = true; }
            if (!locked) { LastError = "outro programa da ASUS está usando a tela"; return false; }
            byte[] x; while (replies.TryTake(out x)) { }
            // mesma ordem da biblioteca da ASUS: o tamanho do quadro é avisado logo depois do quadro anterior (e, no primeiro
            // quadro, antes do modo ao vivo). Ligar o modo ao vivo e só depois avisar o tamanho apagava a tela antes de cada
            // quadro, e aparecia uma faixa preta subindo e descendo.
            if (!announced)
            {
                Cmd(0xEC, 0x7F, 0x03, (byte)len, (byte)(len >> 8), (byte)(len >> 16), (byte)(len >> 24));
                if (!WaitFor(0xEC, 0x7F, 300)) { LastError = "a bomba não confirmou o tamanho do quadro"; return Fail(); }
            }
            // o modo ao vivo é ligado só no começo (ou depois de uma recusa): religar o modo apaga a tela, e o quadro novo
            // aparecia de cima para baixo, com uma faixa preta embaixo
            if (!live)
            {
                Cmd(0xEC, 0x51, 0x20, 0, 0);
                if (!WaitFor(0xEC, 0x51, 300)) { LastError = "a bomba não confirmou o modo ao vivo"; return Fail(); }
                live = true;
            }
            int sent;
            if (!WinUsb_WritePipe(usb, outPipe, frame, len, out sent, IntPtr.Zero) || sent != len) { LastError = "a bomba recusou o quadro (erro " + Marshal.GetLastWin32Error() + ")"; return Fail(); }
            WaitFor(0xEE, 0x20, 200);
            Cmd(0xEC, 0x7F, 0x03, (byte)len, (byte)(len >> 8), (byte)(len >> 16), (byte)(len >> 24));
            announced = WaitFor(0xEC, 0x7F, 300);
            return true;
        }
        catch (Exception e) { LastError = e.Message; return Fail(); }
        finally { if (locked) try { asusLock.ReleaseMutex(); } catch { } }
    }

    static bool announced, live;
    static bool Fail() { Close(); return false; }
}

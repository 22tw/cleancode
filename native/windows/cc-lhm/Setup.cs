// Instalação e remoção do monitoramento avançado, feitas pelo próprio cc-lhm como administrador.
//
//   cc-lhm --install-task --task <nome> --data <sensors.json> --dest <pasta> [--pawnio <PawnIO_setup.exe>] --result <arquivo>
//   cc-lhm --uninstall-task --task <nome> --dest <pasta> --result <arquivo>
//
// Antes (até a 1.4.42), o CleanCode abria um PowerShell escondido, como administrador e com o comando codificado, que
// baixava e executava o instalador do PawnIO e criava a tarefa agendada. Esse padrão é o mesmo de muitos programas
// maliciosos, e o Kaspersky passou a marcar o CleanCode.exe como Trojan. Agora o CleanCode só abre este programa pelo
// pedido de administrador normal do Windows, e cada passo é feito aqui, sem PowerShell:
// 1. confere a assinatura digital do instalador do PawnIO com o WinVerifyTrust (a verificação oficial do Windows) e
//    exige o assinante "namazso", o autor do PawnIO;
// 2. instala o PawnIO em silêncio (código 3010 = instalado, mas o Windows precisa reiniciar);
// 3. para a tarefa antiga e as cópias abertas do cc-lhm, e copia a pasta do cc-lhm para Arquivos de Programas;
// 4. cria a tarefa agendada pelo schtasks com um arquivo XML (logon do usuário, maior privilégio) e a inicia.
// O resultado de cada passo vai para o arquivo --result, em JSON, para o app mostrar o motivo de uma falha.
using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Security.Cryptography.X509Certificates;
using System.Security.Principal;
using System.Text;

static class Setup
{
    static string Arg(string[] args, string name)
    {
        int i = Array.IndexOf(args, name);
        return i >= 0 && i + 1 < args.Length ? args[i + 1] : null;
    }

    static void Result(string file, bool ok, string step, string error, bool reboot = false)
    {
        if (string.IsNullOrEmpty(file)) return;
        try
        {
            File.WriteAllText(file, "{\"ok\":" + (ok ? "true" : "false") + ",\"step\":\"" + Json(step) + "\",\"error\":\"" + Json(error) + "\",\"reboot\":" + (reboot ? "true" : "false") + "}", new UTF8Encoding(false));
        }
        catch { /* o app trata a falta do arquivo como falha */ }
    }

    static string Json(string s)
    {
        var b = new StringBuilder();
        foreach (var c in s ?? "") { if (c == '"' || c == '\\') b.Append('\\').Append(c); else if (c < 0x20) b.Append(' '); else b.Append(c); }
        return b.ToString();
    }

    static int Run(string file, string args, int timeoutMs = 120000)
    {
        var psi = new ProcessStartInfo(file, args) { UseShellExecute = false, CreateNoWindow = true };
        using (var p = Process.Start(psi))
        {
            if (!p.WaitForExit(timeoutMs)) { try { p.Kill(); } catch { } return -1; }
            return p.ExitCode;
        }
    }

    static string Schtasks => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "schtasks.exe");

    // ---------- verificação da assinatura (WinVerifyTrust) ----------
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct WINTRUST_FILE_INFO { public uint cbStruct; public string pcwszFilePath; public IntPtr hFile; public IntPtr pgKnownSubject; }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct WINTRUST_DATA
    {
        public uint cbStruct; public IntPtr pPolicyCallbackData; public IntPtr pSIPClientData; public uint dwUIChoice; public uint fdwRevocationChecks;
        public uint dwUnionChoice; public IntPtr pFile; public uint dwStateAction; public IntPtr hWVTStateData; public IntPtr pwszURLReference;
        public uint dwProvFlags; public uint dwUIContext; public IntPtr pSignatureSettings;
    }
    [DllImport("wintrust.dll", CharSet = CharSet.Unicode)]
    static extern int WinVerifyTrust(IntPtr hwnd, [MarshalAs(UnmanagedType.LPStruct)] Guid action, ref WINTRUST_DATA data);
    static readonly Guid GenericVerifyV2 = new Guid("00AAC56B-CD44-11d0-8CC2-00C04FC295EE");

    /// O arquivo tem uma assinatura digital válida e íntegra (o conteúdo não foi alterado depois de assinado)?
    static bool SignatureValid(string path)
    {
        var fi = new WINTRUST_FILE_INFO { cbStruct = (uint)Marshal.SizeOf(typeof(WINTRUST_FILE_INFO)), pcwszFilePath = path };
        IntPtr pFile = Marshal.AllocHGlobal(Marshal.SizeOf(fi));
        try
        {
            Marshal.StructureToPtr(fi, pFile, false);
            var d = new WINTRUST_DATA
            {
                cbStruct = (uint)Marshal.SizeOf(typeof(WINTRUST_DATA)),
                dwUIChoice = 2,            // WTD_UI_NONE
                fdwRevocationChecks = 0,   // WTD_REVOKE_NONE
                dwUnionChoice = 1,         // WTD_CHOICE_FILE
                pFile = pFile,
                dwStateAction = 0,
                dwProvFlags = 0x10,        // WTD_CACHE_ONLY_URL_RETRIEVAL (não espera a internet)
            };
            return WinVerifyTrust(new IntPtr(-1), GenericVerifyV2, ref d) == 0;
        }
        finally { Marshal.FreeHGlobal(pFile); }
    }

    static string SignerOrg(string path)
    {
        try { return new X509Certificate2(X509Certificate.CreateFromSignedFile(path)).Subject; } catch { return ""; }
    }

    // ---------- tarefa agendada ----------
    static string TaskXml(string exe, string args, string user)
    {
        string esc(string s) => System.Security.SecurityElement.Escape(s);
        return "<?xml version=\"1.0\" encoding=\"UTF-16\"?>\n" +
            "<Task version=\"1.2\" xmlns=\"http://schemas.microsoft.com/windows/2004/02/mit/task\">\n" +
            "  <RegistrationInfo><Description>CleanCode: leitura avançada dos sensores e controle das ventoinhas</Description></RegistrationInfo>\n" +
            "  <Triggers><LogonTrigger><Enabled>true</Enabled><UserId>" + esc(user) + "</UserId></LogonTrigger></Triggers>\n" +
            "  <Principals><Principal id=\"Author\"><UserId>" + esc(user) + "</UserId><LogonType>InteractiveToken</LogonType><RunLevel>HighestAvailable</RunLevel></Principal></Principals>\n" +
            "  <Settings><MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy><DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>" +
            "<StopIfGoingOnBatteries>false</StopIfGoingOnBatteries><ExecutionTimeLimit>PT0S</ExecutionTimeLimit><Enabled>true</Enabled></Settings>\n" +
            "  <Actions Context=\"Author\"><Exec><Command>" + esc(exe) + "</Command><Arguments>" + esc(args) + "</Arguments></Exec></Actions>\n" +
            "</Task>\n";
    }

    static void StopOthers()
    {
        int me = Process.GetCurrentProcess().Id;
        foreach (var p in Process.GetProcessesByName("cc-lhm"))
        {
            if (p.Id == me) continue;
            try { p.Kill(); p.WaitForExit(5000); } catch { }
        }
    }

    static bool IsAdmin()
    {
        try { return new WindowsPrincipal(WindowsIdentity.GetCurrent()).IsInRole(WindowsBuiltInRole.Administrator); } catch { return false; }
    }

    /// Instala o PawnIO (se pedido), copia o cc-lhm e cria a tarefa. Devolve 0 quando dá certo.
    public static int Install(string[] args)
    {
        string result = Arg(args, "--result"), task = Arg(args, "--task"), data = Arg(args, "--data"), dest = Arg(args, "--dest"), pawnio = Arg(args, "--pawnio");
        string step = "início";
        try
        {
            if (!IsAdmin()) { Result(result, false, step, "o programa não está rodando como administrador"); return 10; }
            if (string.IsNullOrEmpty(task) || string.IsNullOrEmpty(data) || string.IsNullOrEmpty(dest)) { Result(result, false, step, "faltam argumentos"); return 11; }
            // a cópia só vai para Arquivos de Programas\CleanCode Helpers (pasta que só um administrador altera e que a
            // atualização do CleanCode não apaga)
            string pf = Environment.GetEnvironmentVariable("ProgramW6432") ?? Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
            if (!Path.GetFullPath(dest).StartsWith(Path.Combine(pf, "CleanCode Helpers") + "\\", StringComparison.OrdinalIgnoreCase)) { Result(result, false, step, "pasta de destino não permitida"); return 12; }
            string dataDir = Path.GetDirectoryName(data);
            Directory.CreateDirectory(dataDir);
            string rebootMark = Path.Combine(dataDir, "reboot");
            try { File.Delete(rebootMark); } catch { }
            bool reboot = false;

            if (!string.IsNullOrEmpty(pawnio))
            {
                step = "assinatura do PawnIO";
                if (!File.Exists(pawnio)) { Result(result, false, step, "o instalador do PawnIO não foi encontrado"); return 20; }
                if (!SignatureValid(pawnio)) { Result(result, false, step, "a assinatura digital do instalador do PawnIO não é válida"); return 21; }
                if (SignerOrg(pawnio).IndexOf("O=namazso", StringComparison.OrdinalIgnoreCase) < 0) { Result(result, false, step, "o instalador do PawnIO não foi assinado pelo autor do PawnIO"); return 22; }
                step = "instalação do PawnIO";
                int code = Run(pawnio, "-install -silent", 10 * 60000);
                if (code != 0 && code != 3010) { Result(result, false, step, "o instalador do PawnIO terminou com o código " + code); return 23; }
                if (code == 3010) { reboot = true; File.WriteAllText(rebootMark, ""); }
            }

            step = "parar a tarefa antiga";
            Run(Schtasks, "/End /TN \"" + task + "\"", 30000);
            StopOthers();
            // marcadores de queda antigos: começam do zero com o helper novo
            try
            {
                string markers = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "CleanCode", "lhm");
                if (Directory.Exists(markers)) foreach (var f in Directory.GetFiles(markers, "opening-*")) { try { File.Delete(f); } catch { } }
            }
            catch { }

            step = "copiar o programa dos sensores";
            string src = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
            Directory.CreateDirectory(dest);
            foreach (var f in Directory.GetFiles(src, "*", SearchOption.AllDirectories))
            {
                string rel = f.Substring(src.Length).TrimStart('\\');
                string to = Path.Combine(dest, rel);
                Directory.CreateDirectory(Path.GetDirectoryName(to));
                File.Copy(f, to, true);
            }

            step = "criar a tarefa agendada";
            string user = WindowsIdentity.GetCurrent().Name;
            string xml = Path.Combine(Path.GetTempPath(), "cleancode-task-" + Guid.NewGuid().ToString("N") + ".xml");
            File.WriteAllText(xml, TaskXml(Path.Combine(dest, "cc-lhm.exe"), "--loop --out \"" + data + "\"", user), Encoding.Unicode);
            int tc = Run(Schtasks, "/Create /TN \"" + task + "\" /XML \"" + xml + "\" /F", 60000);
            try { File.Delete(xml); } catch { }
            if (tc != 0) { Result(result, false, step, "o schtasks terminou com o código " + tc); return 30; }
            Run(Schtasks, "/Run /TN \"" + task + "\"", 30000);

            Result(result, true, "pronto", "", reboot);
            return 0;
        }
        catch (Exception e) { Result(result, false, step, e.Message); return 1; }
    }

    /// Para e apaga a tarefa e a cópia em Arquivos de Programas.
    public static int Uninstall(string[] args)
    {
        string result = Arg(args, "--result"), task = Arg(args, "--task"), dest = Arg(args, "--dest");
        try
        {
            if (!IsAdmin()) { Result(result, false, "início", "o programa não está rodando como administrador"); return 10; }
            Run(Schtasks, "/End /TN \"" + task + "\"", 30000);
            StopOthers();
            Run(Schtasks, "/Delete /TN \"" + task + "\" /F", 30000);
            // só apaga a pasta da cópia se ela for a pasta esperada (dentro de Arquivos de Programas\CleanCode)
            if (!string.IsNullOrEmpty(dest) && Directory.Exists(dest) && dest.IndexOf("\\CleanCode\\", StringComparison.OrdinalIgnoreCase) >= 0
                && AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\').ToLowerInvariant() != dest.TrimEnd('\\').ToLowerInvariant())
            {
                try { Directory.Delete(dest, true); } catch { }
            }
            Result(result, true, "pronto", "");
            return 0;
        }
        catch (Exception e) { Result(result, false, "remoção", e.Message); return 1; }
    }
}

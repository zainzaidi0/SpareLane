// .NET Framework 4.x tray host. The download manager never requests elevation.
using System;
using System.Diagnostics;
using System.Windows.Forms;
using System.Drawing;
using System.IO;
using System.Threading;
using System.Text.RegularExpressions;
using System.Reflection;
[assembly:AssemblyVersion("0.5.0.0")]
[assembly:AssemblyProduct("SpareLane")]
class Tray : ApplicationContext {
    readonly string root=AppDomain.CurrentDomain.BaseDirectory;
    readonly NotifyIcon icon = new NotifyIcon();
    readonly Process child=new Process();
    readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer();
    string link;
    void Open(object s, EventArgs e) {
        try { Process.Start(new ProcessStartInfo(link){UseShellExecute=true}); }
        catch { MessageBox.Show("Open this private link in your default browser. Keep the link private.\n"+link,"SpareLane"); }
    }
    void Traffic(object s, EventArgs e) {
        try { Process.Start(new ProcessStartInfo(Path.Combine(root,"SpareLaneTraffic.exe")){UseShellExecute=true,Verb="runas"}); }
        catch { MessageBox.Show("Windows traffic controls were not opened. The download manager can still run.","SpareLane"); }
    }
    void Quit(object s,EventArgs e) {
        if(MessageBox.Show("Exit SpareLane? Downloads, app connections and speed checks will stop. Scheduled downloads wait until you reopen the app.","SpareLane",MessageBoxButtons.YesNo,MessageBoxIcon.Question)!=DialogResult.Yes) return;
        try { child.StandardInput.WriteLine("quit"); child.StandardInput.Flush(); } catch {}
    }
    public Tray(){
        string node=Path.Combine(root,"node.exe");
        child.StartInfo=new ProcessStartInfo(node,"desktop/server.js --no-open --tray"){
            WorkingDirectory=root,UseShellExecute=false,CreateNoWindow=true,
            RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true
        };
        child.StartInfo.EnvironmentVariables.Remove("NODE_OPTIONS");
        child.StartInfo.EnvironmentVariables.Remove("NODE_PATH");
        child.Start();
        child.ErrorDataReceived+=delegate{};
        child.BeginErrorReadLine();
        string line;
        while((line=child.StandardOutput.ReadLine())!=null) {
            if(Regex.IsMatch(line,@"^http://127\.0\.0\.1:43671/#[a-f0-9]{64}$")) {link=line; break;}
        }
        if(link==null) throw new Exception("Check if SpareLane is already running. Close older versions and retry. If needed, run Open-SpareLane.cmd to see the error.");
        var menu=new ContextMenuStrip();
        menu.Items.Add("Open dashboard",null,Open);
        menu.Items.Add("Windows traffic (admin)...",null,Traffic);
        menu.Items.Add("Downloads folder",null,delegate {
            string folder=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),"SpareLane","Downloads");
            Directory.CreateDirectory(folder);
            Process.Start(new ProcessStartInfo(folder){UseShellExecute=true});
        });
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("Exit SpareLane",null,Quit);
        icon.Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        icon.Text="SpareLane 0.5.0";
        icon.ContextMenuStrip=menu;
        icon.DoubleClick+=Open;
        icon.Visible=true;
        timer.Interval=800;
        timer.Tick+=delegate {
           if(child.HasExited) { timer.Stop(); icon.Visible=false;icon.Dispose();child.Dispose();ExitThread(); }
        };
        timer.Start();Open(null,null);
    }
    [STAThread] static void Main(){
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        bool created;
        using(var gate=new Mutex(true,@"Local\SpareLaneTrayV04",out created)){
            if(!created){MessageBox.Show("SpareLane is running. Double-click its icon in the notification area.","SpareLane");return;}
            try {Application.Run(new Tray());}
            catch(Exception e){MessageBox.Show(e.Message,"SpareLane");}
        }
    }
}

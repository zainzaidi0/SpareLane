// Optional separate Windows utility. No RPC, browser requests, packet payloads or stored endpoints.
using System;
using System.IO;
using System.Diagnostics;
using System.Drawing;
using System.Windows.Forms;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Security.Principal;
using System.Reflection;
[assembly:AssemblyVersion("0.5.0.0")]
[assembly:AssemblyProduct("SpareLane Windows Traffic")]
internal class Meter {
    [StructLayout(LayoutKind.Sequential)]
    struct TcpRow {public uint state, local, localPort, remote, remotePort;}
    [StructLayout(LayoutKind.Sequential)]
    struct Owner {public TcpRow row; public uint pid;}
    [StructLayout(LayoutKind.Sequential)]
    struct Counters {
        public ulong outgoing,outSegments,incoming,inSegments,allOut,allIn;
        public uint softErrors,reason,una,nxt,max;
        public ulong acked;
        public uint recvNext;
        public ulong received;
    }
    [DllImport("iphlpapi.dll")]
    static extern uint GetExtendedTcpTable(IntPtr table,ref int size,bool sorted,int family,int tableClass,uint reserved);
    [DllImport("iphlpapi.dll")]
    static extern uint SetPerTcpConnectionEStats(ref TcpRow row,int type,ref byte rw,uint version,uint size,uint offset);
    [DllImport("iphlpapi.dll")]
    static extern uint GetPerTcpConnectionEStats(ref TcpRow row,int type,ref byte rw,uint ver,uint length,IntPtr ros,uint v2,uint n2,out Counters data,uint v3,uint n3);
    [DllImport("iphlpapi.dll", EntryPoint="GetPerTcpConnectionEStats")]
    static extern uint ReadFlag(ref TcpRow row,int type,ref byte rw,uint ver,uint length,IntPtr ros,uint v2,uint n2,IntPtr rod,uint v3,uint n3);
    public class Totals { public int count, sampled; public double down,up,seconds; }
    Dictionary<string,Counters> last=new Dictionary<string,Counters>();
    Dictionary<string,TcpRow> owned=new Dictionary<string,TcpRow>();
    readonly Stopwatch watch=Stopwatch.StartNew();
    double previous;
    public void Release() {
        byte off=0;
        foreach(var item in owned.Values){
            var row=item;
            SetPerTcpConnectionEStats(ref row,1,ref off,0,1,0);
        }
        owned.Clear();
    }
    public Dictionary<string,Totals> Tick(){
        var next=new Dictionary<string,Counters>();
        var data=new Dictionary<string,Totals>(StringComparer.OrdinalIgnoreCase);
        var active=new HashSet<string>();
        var names=new Dictionary<uint,string>();
        int size=0;
        GetExtendedTcpTable(IntPtr.Zero,ref size,false,2,5,0);
        if(size<=0 || size>32000000)throw new Exception("TCP table unavailable.");
        int room=size+8192;
        var ptr=Marshal.AllocHGlobal(room);
        double now=watch.Elapsed.TotalSeconds;
        double elapsed=Math.Max(0.1,now-previous);
        try{
            if(GetExtendedTcpTable(ptr,ref room,false,2,5,0)!=0)throw new Exception("Refreshing TCP table...");
            int count=Marshal.ReadInt32(ptr), stride=Marshal.SizeOf(typeof(Owner));
            if(count<0 || count>(size+8192-4)/stride)throw new Exception("Invalid TCP table.");
            for(int i=0;i<count;i++){
                var x=(Owner)Marshal.PtrToStructure(IntPtr.Add(ptr,4+i*stride),typeof(Owner));
                if(x.row.state!=5 || (x.row.remote&255)==127 || x.pid<=4)continue;
                string name;
                if(!names.TryGetValue(x.pid,out name)){
                    try{using(var proc=Process.GetProcessById((int)x.pid))name=proc.ProcessName+".exe";}
                    catch{continue;}
                    names[x.pid]=name;
                }
                if(!data.ContainsKey(name))data[name]=new Totals();
                var total=data[name]; total.count++;
                var row=x.row;
                string key=x.pid+"-"+row.local+"-"+row.localPort+"-"+row.remote+"-"+row.remotePort;
                active.Add(key);
                byte enabled=0;
                Counters stats,old;
                uint rc=ReadFlag(ref row,1,ref enabled,0,1,IntPtr.Zero,0,0,IntPtr.Zero,0,0);
                if(rc!=0 || enabled==0){
                    if(enabled==0 && rc==0){
                        byte on=1;
                        if(SetPerTcpConnectionEStats(ref row,1,ref on,0,1,0)==0)owned[key]=row;
                    }
                    continue;
                }
                if(GetPerTcpConnectionEStats(ref row,1,ref enabled,0,1,IntPtr.Zero,0,0,out stats,0,(uint)Marshal.SizeOf(typeof(Counters)))!=0 || enabled==0)continue;
                next[key]=stats;
                if(last.TryGetValue(key,out old) && old.incoming<=stats.incoming && old.outgoing<=stats.outgoing){
                    total.sampled++;total.seconds=elapsed;
                    total.down+=(stats.incoming-old.incoming)*8.0/1000000/elapsed;
                    total.up+=(stats.outgoing-old.outgoing)*8.0/1000000/elapsed;
                }
            }
            foreach(var key in new List<string>(owned.Keys))if(!active.Contains(key))owned.Remove(key);
            last=next;previous=now;return data;
        }finally{Marshal.FreeHGlobal(ptr);}
    }
}
internal class Traffic: Form {
    readonly Meter meter=new Meter();
    // Up to seven consecutive samples, weighted by elapsed time.
    readonly Dictionary<string,Queue<Meter.Totals>> recent=new Dictionary<string,Queue<Meter.Totals>>(StringComparer.OrdinalIgnoreCase);
    string[] Rates(string name,Meter.Totals d){
        if(d.sampled==0){recent.Remove(name);return new string[]{"-","-","-","-"};}
        Queue<Meter.Totals> q;
        if(!recent.TryGetValue(name,out q))recent[name]=q=new Queue<Meter.Totals>();
        if(d.seconds>4)q.Clear();
        q.Enqueue(d);
        if(q.Count>7)q.Dequeue();
        double seconds=0,rx=0,tx=0;
        foreach(var sample in q){seconds+=sample.seconds;rx+=sample.down*sample.seconds;tx+=sample.up*sample.seconds;}
        return new string[]{d.down.ToString("F2"),(rx/seconds).ToString("F2"),d.up.ToString("F2"),(tx/seconds).ToString("F2")};
    }
    readonly ListView list=new ListView();
    readonly NumericUpDown rate=new NumericUpDown();
    readonly Label status=new Label();
    readonly Button apply=new Button(),remove=new Button();
    readonly Timer timer=new Timer();
    readonly string policy="SpareLane-"+Guid.NewGuid().ToString("N");
    string selected="", limited="";
    DateTime until;
    public Traffic(){
        Text="SpareLane   /   Windows traffic";StartPosition=FormStartPosition.CenterScreen;
        Font=new Font("Segoe UI",10); BackColor=Color.White; ClientSize=new Size(770,530);
        FormBorderStyle=FormBorderStyle.FixedDialog;MaximizeBox=false;
        var intro=new Label{Text="Active applications   /   IPv4 TCP",Font=new Font("Segoe UI",16,FontStyle.Bold),AutoSize=true,Location=new Point(22,17)};
        var note=new Label{Text="Mbps for established IPv4 TCP. Avg uses up to 7 samples (~10 s). UDP, QUIC and IPv6 excluded. A dash means no sample.",Location=new Point(25,60),Size=new Size(725,42)};
        list.SetBounds(25,103,720,245);list.View=View.Details;list.FullRowSelect=true;list.MultiSelect=false;list.HideSelection=false;
        list.Columns.Add("Application",188);list.Columns.Add("Sampled / total",120);
        list.Columns.Add("Receive",98);list.Columns.Add("Avg receive",104);
        list.Columns.Add("Send",88);list.Columns.Add("Avg send",94);
        list.SelectedIndexChanged+=delegate{if(list.SelectedItems.Count==1)selected=list.SelectedItems[0].Text;};
        status.SetBounds(25,360,720,48);status.Text="Select an application to request a temporary outbound limit. No rule is active.";
        rate.SetBounds(26,415,95,30);rate.Minimum=1;rate.Maximum=1000;rate.Value=5;
        var units=new Label{Text="Mbps upload",Location=new Point(130,418),AutoSize=true};
        apply.SetBounds(270,410,255,39);apply.Text="Limit selected app for 10 min";
        remove.SetBounds(538,410,207,39);remove.Text="Remove my limit";remove.Enabled=false;
        var hint=new Label{Text="One rule at a time. Windows applies it by executable name. New connections may be required.\nClosing this window removes its rule. Restart Windows if a crash leaves a limit in place.",Location=new Point(25,462),Size=new Size(720,60)};
        Controls.AddRange(new Control[]{intro,note,list,status,rate,units,apply,remove,hint});
        apply.Click+=delegate{
            if(list.SelectedItems.Count!=1)return;
            string name=list.SelectedItems[0].Text;
            if(!Regex.IsMatch(name,@"^[a-zA-Z0-9][a-zA-Z0-9_ .-]{0,96}\.exe$") ||
                Regex.IsMatch(name,@"^(svchost|lsass|services|wininit|csrss|winlogon|system)\.exe$",RegexOptions.IgnoreCase)){
                MessageBox.Show("Choose a regular application.");return;}
            int mbps=(int)rate.Value;
            if(MessageBox.Show("Limit outbound traffic for ALL processes named "+name+" to "+mbps+" Mbps for up to 10 minutes? Other users may be affected. Downloads are unchanged.","Confirm temporary Windows QoS",MessageBoxButtons.YesNo,MessageBoxIcon.Question)!=DialogResult.Yes)return;
            try {
              Run("New-NetQosPolicy -PolicyStore ActiveStore -Name '"+policy+"' -AppPathNameMatchCondition '"+name+"' -ThrottleRateActionBitsPerSecond "+(mbps*1000000)+" | Out-Null");
              limited=name;until=DateTime.UtcNow.AddMinutes(10);apply.Enabled=false;rate.Enabled=false;remove.Enabled=true;
            }catch(Exception e){MessageBox.Show(e.Message,"Windows QoS unavailable");}
        };
        remove.Click+=delegate{ClearRule();};
        timer.Interval=1500;timer.Tick+=delegate{UpdateStats();};timer.Start();
        FormClosing+=delegate(object sender,FormClosingEventArgs e){
            timer.Stop();
            if(!ClearRule() && MessageBox.Show("Could not remove "+policy+". Restart Windows to clear the temporary rule. Exit anyway?","Cleanup warning",MessageBoxButtons.YesNo)!=DialogResult.Yes){timer.Start();e.Cancel=true;return;}
            meter.Release();
        };
    }
    static void Run(string action){
        string shell=Path.Combine(Environment.SystemDirectory,@"WindowsPowerShell\v1.0\powershell.exe");
        var psi=new ProcessStartInfo(shell,"-NoLogo -NonInteractive -NoProfile -Command \"$ErrorActionPreference='Stop'; Import-Module NetQos; "+action+"\""){
           UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=Environment.SystemDirectory};
        psi.EnvironmentVariables["PSModulePath"]=Path.Combine(Environment.SystemDirectory,@"WindowsPowerShell\v1.0\Modules");
        using(var p=Process.Start(psi)){
          p.WaitForExit();
          if(p.ExitCode!=0)throw new Exception("Windows did not confirm the rule. Check NetQos availability and local policy.");
        }
    }
    bool ClearRule(){
        if(limited=="")return true;
        try{
            Run("if(Get-NetQosPolicy -PolicyStore ActiveStore | Where-Object { $_.Name -eq '"+policy+"' }) { Remove-NetQosPolicy -PolicyStore ActiveStore -Name '"+policy+"' -Confirm:$false }; if(Get-NetQosPolicy -PolicyStore ActiveStore | Where-Object { $_.Name -eq '"+policy+"' }) { throw 'Rule still present' }");
            limited="";apply.Enabled=true;rate.Enabled=true;remove.Enabled=false;status.Text="Temporary limit removed.";return true;
        }catch{status.Text="Removal failed. Retry or reboot. Rule: "+policy;return false;}
    }
    void UpdateStats(){
        if(limited!=""){
          var left=until-DateTime.UtcNow;
          if(left.TotalSeconds<=0){if(!ClearRule())until=DateTime.UtcNow.AddSeconds(30);}
          else status.Text=limited+"   /   "+rate.Value+" Mbps outgoing rule   /   "+(int)left.TotalSeconds+" seconds left";
        }
        try{
            var info=meter.Tick();
            foreach(string name in new List<string>(recent.Keys))if(!info.ContainsKey(name))recent.Remove(name);
            list.BeginUpdate();list.Items.Clear();
            foreach(var pair in info){
              var d=pair.Value;var r=Rates(pair.Key,d);
              var item=list.Items.Add(new ListViewItem(new[]{pair.Key,d.sampled+" / "+d.count,r[0],r[1],r[2],r[3]}));
              if(pair.Key==selected)item.Selected=true;
            }
        }catch(Exception e){if(limited=="")status.Text=e.Message;}
        finally{list.EndUpdate();}
    }
    [STAThread] static void Main(){
       Application.EnableVisualStyles();
       if(!new WindowsPrincipal(WindowsIdentity.GetCurrent()).IsInRole(WindowsBuiltInRole.Administrator)){
         MessageBox.Show("Open Windows traffic from the SpareLane tray menu and approve the Windows prompt.");return;
       }
       bool created;
       using(var gate=new System.Threading.Mutex(true,@"Local\SpareLaneTrafficV04",out created)){
          if(created) Application.Run(new Traffic());
       }
    }
}

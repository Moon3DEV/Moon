param([string]$Check,[switch]$PublicProbe)
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
function Read-Field($Name,[scriptblock]$Read) {
    try {
        $value=& $Read
        if($null -eq $value -or ($value -is [string] -and $value -eq '')){return [ordered]@{name=$Name;status='Not available';value='Windows returned no data.'}}
        [ordered]@{name=$Name;status='OK';value=$value}
    } catch {
        $reason=if($_.Exception -is [UnauthorizedAccessException] -or $_.CategoryInfo.Category -eq 'PermissionDenied'){'Needs admin'}else{'Unavailable on this system'}
        [ordered]@{name=$Name;status='Not available';value=$reason}
    }
}
$fields=@(switch($Check) {
    'Inventory' {
        Read-Field 'Computer' {Get-CimInstance Win32_ComputerSystem | Select-Object Name,Manufacturer,Model,TotalPhysicalMemory}
        Read-Field 'System serial' {(Get-CimInstance Win32_ComputerSystemProduct).IdentifyingNumber}
        Read-Field 'Windows' {Get-CimInstance Win32_OperatingSystem | Select-Object Caption,Version,BuildNumber,@{n='Installed';e={$_.InstallDate.ToString('o')}}}
        Read-Field 'CPU' {Get-CimInstance Win32_Processor | Select-Object Name,NumberOfCores,NumberOfLogicalProcessors,MaxClockSpeed}
        Read-Field 'Memory modules' {Get-CimInstance Win32_PhysicalMemory | Select-Object DeviceLocator,Capacity,ConfiguredClockSpeed,SMBIOSMemoryType,Manufacturer}
        Read-Field 'GPU' {Get-CimInstance Win32_VideoController | ForEach-Object {
            $bytes=$null
            $driver=(Get-ItemProperty -LiteralPath ('HKLM:\SYSTEM\CurrentControlSet\Enum\'+$_.PNPDeviceID) -Name Driver -ErrorAction SilentlyContinue).Driver
            if($driver){$bytes=(Get-ItemProperty -LiteralPath ('HKLM:\SYSTEM\CurrentControlSet\Control\Class\'+$driver) -Name 'HardwareInformation.qwMemorySize' -ErrorAction SilentlyContinue).'HardwareInformation.qwMemorySize'}
            [pscustomobject]@{Name=$_.Name;DriverVersion=$_.DriverVersion;VRAMBytes=if($bytes -gt 0){$bytes}else{'Not available from the driver'}}
        }}
    }
    'Storage' {
        Read-Field 'Physical disks' {Get-PhysicalDisk | Select-Object FriendlyName,@{n='MediaType';e={[string]$_.MediaType}},@{n='BusType';e={[string]$_.BusType}},Size,@{n='HealthStatus';e={[string]$_.HealthStatus}},OperationalStatus}
        Read-Field 'Volumes' {Get-Volume | Select-Object DriveLetter,FileSystem,Size,SizeRemaining,HealthStatus}
        Read-Field 'Partitions' {Get-Partition | Select-Object DiskNumber,PartitionNumber,DriveLetter,Size,Type}
        Read-Field 'Drive reliability' {Get-PhysicalDisk | Get-StorageReliabilityCounter | Select-Object DeviceId,Temperature,Wear,ReadErrorsTotal,WriteErrorsTotal}
    }
    'Devices' {
        Read-Field 'Battery' {Get-CimInstance Win32_Battery | Select-Object Name,BatteryStatus,EstimatedChargeRemaining}
        Read-Field 'Network adapters' {Get-NetAdapter | Select-Object Name,MacAddress,Status}
        Read-Field 'IP configuration' {Get-NetIPConfiguration | ForEach-Object {[pscustomobject]@{Adapter=$_.InterfaceAlias;IPv4=$_.IPv4Address.IPAddress;IPv6=$_.IPv6Address.IPAddress}}}
        Read-Field 'Displays' {Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorID | ForEach-Object {[pscustomobject]@{Name=-join ($_.UserFriendlyName | Where-Object {$_} | ForEach-Object {[char]$_});Active=$_.Active}}}
    }
    'Firmware' {
        Read-Field 'BIOS' {Get-CimInstance Win32_BIOS | Select-Object Manufacturer,SMBIOSBIOSVersion,SerialNumber,@{n='Released';e={$_.ReleaseDate.ToString('o')}}}
        Read-Field 'Motherboard' {Get-CimInstance Win32_BaseBoard | Select-Object Manufacturer,Product,Version}
        Read-Field 'Secure Boot' {Confirm-SecureBootUEFI}
        Read-Field 'TPM' {Get-CimInstance -Namespace root/cimv2/security/microsofttpm -Class Win32_Tpm | Select-Object SpecVersion,IsEnabled_InitialValue,IsActivated_InitialValue}
    }
    'Updates' {
        Read-Field 'Installed updates' {Get-HotFix | Sort-Object InstalledOn -Descending | Select-Object -First 6 HotFixID,@{n='Installed';e={[string]$_.InstalledOn}}}
        Read-Field 'Windows Update service' {Get-Service wuauserv | Select-Object @{n='Status';e={[string]$_.Status}},@{n='StartType';e={[string]$_.StartType}}}
        Read-Field 'Pending reboot' {(Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending') -or (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired')}
        Read-Field 'Critical and error events (7 days)' {
            try{$counts=@(Get-WinEvent -FilterHashtable @{LogName='System';Level=1,2;StartTime=(Get-Date).AddDays(-7)} -ErrorAction Stop | Group-Object ProviderName,Id | Sort-Object Count -Descending)}
            catch{if($_.FullyQualifiedErrorId -like 'NoMatchingEventsFound*'){return 0};throw}
            $counts | Select-Object -First 20 Name,Count
        }
        Read-Field 'Devices with errors' {@(Get-CimInstance Win32_PnPEntity -Filter 'ConfigManagerErrorCode != 0').Count}
    }
    'Security' {
        Read-Field 'Registered antivirus' {Get-CimInstance -Namespace root/SecurityCenter2 -ClassName AntivirusProduct | Select-Object displayName,productState}
        Read-Field 'Defender' {Get-MpComputerStatus | Select-Object AntivirusEnabled,RealTimeProtectionEnabled,AntivirusSignatureAge}
        Read-Field 'Firewall' {Get-NetFirewallProfile | Select-Object Name,Enabled}
        Read-Field 'BitLocker' {Get-BitLockerVolume | Select-Object MountPoint,ProtectionStatus,VolumeStatus}
        Read-Field 'Local administrators' {Get-LocalGroupMember -SID 'S-1-5-32-544' | Select-Object Name,ObjectClass,PrincipalSource}
    }
    'Performance' {
        Read-Field 'Uptime and memory' {Get-CimInstance Win32_OperatingSystem | Select-Object @{n='UptimeHours';e={[math]::Round(((Get-Date)-$_.LastBootUpTime).TotalHours,1)}},TotalVisibleMemorySize,FreePhysicalMemory}
        Read-Field 'Startup programs' {@(Get-CimInstance Win32_StartupCommand).Count}
        Read-Field 'Top memory processes' {Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 5 ProcessName,WorkingSet64}
        Read-Field 'Top cumulative CPU processes' {Get-Process | Sort-Object CPU -Descending | Select-Object -First 5 ProcessName,CPU}
        Read-Field 'Battery wear' { $design=Get-CimInstance -Namespace root/wmi -Class BatteryStaticData; $full=Get-CimInstance -Namespace root/wmi -Class BatteryFullChargedCapacity; foreach($battery in $design){$match=$full | Where-Object InstanceName -eq $battery.InstanceName | Select-Object -First 1; if($match -and $battery.DesignedCapacity -gt 0){[math]::Round(100*(1-$match.FullChargedCapacity/$battery.DesignedCapacity),1)}} }
    }
    'Network' {
        Read-Field 'DNS servers' {Get-DnsClientServerAddress | Where-Object ServerAddresses | Select-Object InterfaceAlias,ServerAddresses}
        Read-Field 'Gateway reachability (local only)' {Get-NetRoute -DestinationPrefix '0.0.0.0/0' | Select-Object -ExpandProperty NextHop -Unique | Where-Object {$_ -ne '0.0.0.0'} | ForEach-Object {$ping=[Net.NetworkInformation.Ping]::new();try{[pscustomobject]@{Gateway=$_;Reachable=($ping.Send($_,700).Status -eq 'Success')}}finally{$ping.Dispose()}}}
        if($PublicProbe){
            Read-Field 'Public ping' {$ping=[Net.NetworkInformation.Ping]::new();try{$ping.Send('1.1.1.1',1500).Status -eq 'Success'}finally{$ping.Dispose()}}
        }
    }
})
ConvertTo-Json -InputObject $fields -Depth 6 -Compress

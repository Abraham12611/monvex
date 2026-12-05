<#
.SYNOPSIS
  Drive the Monvex GitHub Codespace from this laptop so nothing heavy compiles locally.

.EXAMPLE
  ./scripts/cs.ps1 status
  ./scripts/cs.ps1 sync
  ./scripts/cs.ps1 run "cargo test -p pmc-risk"        # run in anchor/ on the box
  ./scripts/cs.ps1 run "anchor build" -Dir anchor
  ./scripts/cs.ps1 bg "pnpm -r build" build.log        # long job in the background
  ./scripts/cs.ps1 log build.log
  ./scripts/cs.ps1 pull-artifact anchor/target/deploy/pm_credit.so ./anchor/fixtures/
  ./scripts/cs.ps1 stop
#>
param(
  [Parameter(Mandatory = $true, Position = 0)]
  [ValidateSet('status', 'start', 'stop', 'sync', 'run', 'bg', 'log', 'pull-artifact', 'push-file', 'shell-env')]
  [string]$Action,
  [Parameter(Position = 1)] [string]$Arg1,
  [Parameter(Position = 2)] [string]$Arg2,
  [string]$Dir = '.',
  [string]$Name = 'monvex-dev'
)

$ErrorActionPreference = 'Stop'
$remoteRoot = '/workspaces/monvex'
$envPrefix = 'export PATH="$HOME/.local/share/solana/install/active_release/bin:$HOME/.cargo/bin:$HOME/.avm/bin:$PATH"; source "$HOME/.cargo/env" 2>/dev/null;'

function Get-Cs {
  $list = gh codespace list --json name,displayName,state | ConvertFrom-Json
  $cs = $list | Where-Object { $_.displayName -eq $Name } | Select-Object -First 1
  if (-not $cs) { throw "No codespace with display name '$Name'. Create it first (see plan/03-tech/05-low-resource-build-workflow.md)." }
  return $cs
}

function Invoke-Remote([string]$Command) {
  $cs = Get-Cs
  # NativeCommandError noise from gh on stderr is expected; do not stop on it.
  $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  gh codespace ssh -c $cs.name -- "$envPrefix cd $remoteRoot && $Command" 2>&1 | ForEach-Object { "$_" }
  $ErrorActionPreference = $old
}

switch ($Action) {
  'status' { $cs = Get-Cs; "$($cs.name)  state=$($cs.state)" }
  'start'  { $cs = Get-Cs; gh codespace ssh -c $cs.name -- 'echo started' 2>&1 | Out-Null; "ok" }
  'stop'   { $cs = Get-Cs; gh codespace stop -c $cs.name; "stopped" }
  'sync'   {
    git push -q 2>&1 | Out-Null
    Invoke-Remote 'git pull --ff-only -q && git log --oneline -1'
  }
  'run'    {
    if (-not $Arg1) { throw 'run needs a command' }
    Invoke-Remote "cd $Dir && $Arg1"
  }
  'bg'     {
    if (-not $Arg1) { throw 'bg needs a command' }
    $log = if ($Arg2) { $Arg2 } else { 'bg.log' }
    Invoke-Remote "setsid nohup bash -c 'cd $remoteRoot/$Dir && $Arg1' < /dev/null > ~/$log 2>&1 & echo started -> ~/$log"
  }
  'log'    {
    $n = if ($Arg2) { $Arg2 } else { '40' }
    $cs = Get-Cs
    gh codespace ssh -c $cs.name -- "tail -n $n ~/$Arg1" 2>&1 | ForEach-Object { "$_" }
  }
  'pull-artifact' {
    $cs = Get-Cs
    gh codespace cp -c $cs.name -e "remote:$remoteRoot/$Arg1" $Arg2
  }
  'push-file' {
    $cs = Get-Cs
    gh codespace cp -c $cs.name -e $Arg1 "remote:$remoteRoot/$Arg2"
  }
  'shell-env' { $envPrefix }
}

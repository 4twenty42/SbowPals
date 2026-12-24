; Uninstalling also takes away "Start with the computer". Not when a newer copy is being installed over this one, so the
; choice survives that. Pets people made stay in their own folder either way.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "uk.snowpals.app"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "uk.snowpals.app"
  ${endIf}
!macroend

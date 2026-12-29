namespace PackPatcher;

public enum PlanAction
{
    Add,
    Update,
    Delete,
    Skip
}

public sealed class PatchItem
{
    public string Path { get; init; } = "";
    public PlanAction Action { get; init; }
    public string Sha256 { get; init; } = "";
    public long Size { get; init; }
    public string Reason { get; init; } = "";
    public bool UserModified { get; init; }

    /// <summary>preserve 패턴 때문에 건너뛴 항목 (유저 파일이므로 설치 기록에 남기지 않는다).</summary>
    public bool Preserved { get; init; }

    /// <summary>이 파일이 속한 manifest 레이어 id (예: "mods" · "custom-mods" · "patch").
    /// 구버전 manifest(레이어 없음)거나 삭제 항목이면 빈 문자열.</summary>
    public string LayerId { get; init; } = "";
}

/// <summary>이번 패치에서 할 일 목록.</summary>
public sealed class PatchPlan
{
    public List<PatchItem> Items { get; } = new();
    public List<string> UserModified { get; } = new();

    public int AddCount { get; private set; }
    public int UpdateCount { get; private set; }
    public int DeleteCount { get; private set; }
    public int SkipCount { get; private set; }
    public long DownloadBytes { get; private set; }
    public long DeleteBytes { get; private set; }

    public bool HasWork => AddCount + UpdateCount + DeleteCount > 0;

    /// <summary>이 레이어에서 실제로 내려받아 적용할 파일(추가·변경)이 하나라도 있는가.</summary>
    public bool NeedsLayer(string layerId)
    {
        if (string.IsNullOrEmpty(layerId)) return false;
        foreach (var item in Items)
        {
            if (item.Action != PlanAction.Add && item.Action != PlanAction.Update) continue;
            if (string.Equals(item.LayerId, layerId, StringComparison.OrdinalIgnoreCase)) return true;
        }
        return false;
    }

    public void Compute()
    {
        AddCount = UpdateCount = DeleteCount = SkipCount = 0;
        DownloadBytes = DeleteBytes = 0;

        foreach (var item in Items)
        {
            switch (item.Action)
            {
                case PlanAction.Add:
                    AddCount++;
                    DownloadBytes += item.Size;
                    break;
                case PlanAction.Update:
                    UpdateCount++;
                    DownloadBytes += item.Size;
                    break;
                case PlanAction.Delete:
                    DeleteCount++;
                    DeleteBytes += item.Size;
                    break;
                default:
                    SkipCount++;
                    break;
            }
        }
    }

    public string Summary() =>
        $"추가 {AddCount}개 · 변경 {UpdateCount}개 · 삭제 {DeleteCount}개 · 그대로 {SkipCount}개";
}

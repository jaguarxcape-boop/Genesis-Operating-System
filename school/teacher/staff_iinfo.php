<?php
include_once("../connections/connection.php");

	//get school name;
	$sch_query = mysql_query("SELECT school_name from schoolinfo.school_data") or die(mysql_error());
	$sch_fetch = mysql_fetch_array($sch_query);
	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>staff</title>
</head>

<body>
<div align="center" style="font-size:14px; font-weight:bold">
  <p><?php echo  $sch_fetch['school_name']; ?> </p>
      <p>
      	STAFF INFORMATION       </p>
</div>
<table width="100%" border="1" style="font-size:12px" cellspacing="0" cellpadding="2">
  <tr style="font-weight:bold; background-color:#333; color:#FFF">
    <td width="3%">No.</td>
    <td width="19%">Name of Staff</td>
    <td width="8%">Date oof Birth</td>
    <td width="10%">Date Enroled</td>
    <td width="8%">Staff ID</td>
    <td width="9%">Reg. No</td>
    <td width="8%">SNNIT</td>
    <td width="8%">Rank</td>
    <td width="11%">Qualification</td>
    <td width="8%">Contact 1</td>
    <td width="8%">Contact 1</td>
  </tr>
 	 <?php
  	
	for($i =1; $i <= 2; $i++)
	{
			if($i ==1)
			{
				$sx = 'M'; $gender = "MALES";
				
				
			}
			else
			{
				$sx = 'F'; $gender = "FEMALES";
				
			}
    	
		// get pupils offerng the subject
	$qu_pupils = mysql_query("SELECT concat( title, ' ',lname, ' ', IFNULL(mname, ' '), ' ', fname) as st_nam, doa, dob, gesid, snnit, regid,
								qualification, t3.edname, mobile, phone, t2.rank from schoolinfo.staff_tb as t1
								left JOIN schoolinfo.rank as t2 on t2.rankid = t1.rankid
								left JOIN schoolinfo.education as t3 on t3.education = t1.qualification
								where sex = '$sx'
								order by roleid, lname, fname") or die(mysql_error());				
	
		?>
  <tr style="font-weight:bold; ">
    <td colspan="3" align="center"  style="font-size:12px; font-weight:bold"><?php   echo $gender; ?></td>
    <td width="10%">&nbsp;</td>
    <td width="8%">&nbsp;</td>
    <td width="9%">&nbsp;</td>
     <td width="8%">&nbsp;</td>
     <td width="8%">&nbsp;</td>
    <td width="11%">&nbsp;</td>
    <td width="8%">&nbsp;</td>
     <td width="8%">&nbsp;</td>
  <?php
  	$num = 1;
	while($row_pupil = mysql_fetch_array($qu_pupils))
	{
	
  ?>
  <tr>
    <td><?php  echo $num;?></td>
    <td><?php  echo strtoupper($row_pupil['st_nam']);?></td>
    <td><?php  
						$yr = substr($row_pupil['dob'],0,4);
						$mt = substr($row_pupil['dob'],5,2);
						$dy = substr($row_pupil['dob'],8,2);
						
						if($mt == '')
						{
						}
						else
						{
						switch($mt)
						{
							case 1:
							$month = "JANUARY";
							break;
							case 2:
							$month = "FEBRUARY";
							break;
							case 3:
							$month = "MARCH";
							break;
							case 4:
							$month = "APRIL";
							break;
							case 5:
							$month = "MAY";
							break;
							case 6:
							$month = "JUNE";
							break;
							case 7:
							$month = "JULY";
							break;
							case 8:
							$month = "AUGUST";
							break;
							case 9:
							$month = "SEPTEMBER";
							break;
							case 10:
							$month = "OCTOBER";
							break;
							case 11:
							$month = "NOVEMBER";
							break;
							case 12:
							$month = "DECEMBER";
							break;
							
						}
						
						
						echo " ". $month. " ". $dy. ", ". $yr ;
						}
	?></td>
    <td><?php  
						$yr = substr($row_pupil['doa'],0,4);
						$mt = substr($row_pupil['doa'],5,2);
						$dy = substr($row_pupil['doa'],8,2);
						
						if($mt == '')
						{
						}
						else
						{
						switch($mt)
						{
							case 1:
							$month = "JANUARY";
							break;
							case 2:
							$month = "FEBRUARY";
							break;
							case 3:
							$month = "MARCH";
							break;
							case 4:
							$month = "APRIL";
							break;
							case 5:
							$month = "MAY";
							break;
							case 6:
							$month = "JUNE";
							break;
							case 7:
							$month = "JULY";
							break;
							case 8:
							$month = "AUGUST";
							break;
							case 9:
							$month = "SEPTEMBER";
							break;
							case 10:
							$month = "OCTOBER";
							break;
							case 11:
							$month = "NOVEMBER";
							break;
							case 12:
							$month = "DECEMBER";
							break;
							
						}
						
						
						echo " ". $month. " ". $dy. ", ". $yr ;
						}
	?></td>
    <td><?php  echo strtoupper($row_pupil['gesid']);?></td>
    <td><?php  echo strtoupper($row_pupil['regid']);?></td>
    <td><?php  echo strtoupper($row_pupil['snnit']);?></td>
    <td><?php  echo strtoupper($row_pupil['rank']);?></td>
    <td><?php  echo strtoupper($row_pupil['edname']);?></td>
    <td><?php  echo strtoupper($row_pupil['mobile']);?></td>
    <td><?php  echo strtoupper($row_pupil['phone']);?></td>
  </tr>
  <?php
  	$num++;
	}
	}
  ?>
 
</table>
<?php
	
	mysql_close($schoolcon);
	?>	
</body>
</html>
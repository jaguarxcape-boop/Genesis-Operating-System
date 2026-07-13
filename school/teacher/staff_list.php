<?php
include_once("../connections/connection.php");


	$qu_asses =mysql_query("SELECT session, term, year from schoolassess.current_session");
	$row_assess = mysql_fetch_array($qu_asses);
	
	$term = $row_assess['term'];
	$csession = $row_assess['session'];
	$year = $row_assess['year'];
	
	
	$query = mysql_query("SELECT concat(lname, ' ',  fname, ' ',  ifnull(mname, ' ')) as funl, staffno,dob, t1.staffid,
							t1.qualification,doa, last_school,marital_status, mobile, phone, rank, htown
							from schoolinfo.staff_tb as t1
							WHERE transfer =0
							order by lname, fname") or die(mysql_error());
						
						
						
						
	
	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>student List</title>
</head>

<body>
<div align="center" style="font-size:14px; font-weight:bold">
<p>JASIKAN ST. FRANCIS' COMPLEX SCHOOL </p>
      <p>
      	LIST OF TEACHERS FOR <?php 
				
			echo " FOR ";
		echo " ".$year. " ACADEMIC YEAR"; ?>
      </p>
     
    </div>
<table width="100%" border="1" style="font-size:10px;" cellspacing="0" cellpadding="8">
  <tr style="font-weight:bold; background-color:#333; color:#FFF">
    <td width="4%">No.</td>
    <td width="25%">Name of Teacher</td>
    <td width="8%">Qualification</td>
    <td width="8%">Rank</td>
    <td width="8%">Date of Birth</td>
    <td width="5%">Age</td>
    <td width="9%">Hometown</td>
    <td width="10%">Date of Appointment</td>
    <td width="12%">Institution Attended</td>
    <td width="8%">Marital Status</td>
    <td width="9%">Form</td>
    <td width="9%">Contact</td>
  </tr>
  <?php
  	$num = 1;
	while($row_pupil = mysql_fetch_array($query))
	{
	
  ?>
  <tr>
    <td><?php  echo $num;?></td>
    <td><?php  echo strtoupper($row_pupil['funl']);?></td>
    <td><?php  echo $row_pupil['qualification']; ?></td>
    <td><?php  echo strtoupper($row_pupil['rank']); ?></td>
    <td><?php  
						$yr = substr($row_pupil['dob'],0,4);
						$mt = substr($row_pupil['dob'],5,2);
						$dy = substr($row_pupil['dob'],8,2);
						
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
							default:
							$month = '';
							break;
							
						}
						
						
						echo " ". $month. " ". $dy. ", ". $yr ;
						
						
						 ?></td>
    <td>
    	<?php
			
            $year = date('Y');
			$year2 = substr($year,2,2);
			
			$ag = $year - $yr;
			echo $ag;
		
		?>
    </td>
    <td><?php  echo $row_pupil['htown']; ?></td>
    <td>
    	<?php  
						$yr = substr($row_pupil['doa'],0,4);
						$mt = substr($row_pupil['doa'],5,2);
						$dy = substr($row_pupil['doa'],8,2);
						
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
							default:
							$month = '';
							break;
							
						}
						
						
						echo " ". $month. " ". $dy. ", ". $yr ;
						
						
						 ?>
    </td>
    <td><?php  echo $row_pupil['last_school']; ?></td>
    <td><?php  echo $row_pupil['marital_status']; ?></td>
    <td>&nbsp;</td>
    <td><?php  echo $row_pupil['mobile']; ?></td>
  </tr>
  <?php
  	$num++;
	}
  ?>
  <tr style="font-size:18px; font-weight:bold; font-style:normal">
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
</table>
<?php
	
	mysql_close($schoolcon);
	?>	
</body>
</html>
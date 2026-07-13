<?php
	include_once("../connections/connection.php");
	session_start();
	
	 $usid = $_SESSION['userid'];
  	 $name = $_SESSION['username'] ;
	//get form variables
	$studid = $_POST['studid'];
	$session  = $_POST['session'];
	/////////////////// 
	
	echo " You can disburse school materials to the student";  exit; 
	$query = mysql_query("SELECT regno, t1.studid, concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) as name, 
							t2.session, t2.amount, t2.words, t3.class, t2.fdate, t2.receiptno
							 from schoolinfo.student_tb as t1
							left JOIN schoolmt.paybooks as t2 on t2.studid = t1.studid
							left join schoolinfo.class as t3 on t3.cid = t1.class
							WHERE t2.receiptno ='$receiptno' ") or die(mysql_error());
	$row = mysql_fetch_array($query);
	
	
	$matquery = mysql_query("SELECT  t2.mid, t3.material, t2.quant, t2.amunt, t2.pdate 
						 from schoolmt.sales_tb as t2 
						left join schoolmt.materials as t3 on t3.mid = t2.mid
						WHERE t2.receiptno ='$receiptno' and t2.quant != 0") or die(mysql_error());
	$ccl = $row['class'];
	//get academic year
	$qu_yr = mysql_query("SELECT year from schoolassess.current_session");
	$rw_yr = mysql_fetch_array($qu_yr);
	$scc = $rw_yr['year'];

?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Receipt</title>
<style type="text/css">
.cent {
	text-align: center;
}
.cent {
	font-weight: bold;
	font-size: 18px;
	color: #006;
}
.cent1 {
	font-weight: bold;
	font-size: 18px;
	color: #006;
	text-align:left;
}
.fg {
	font-size: 12px;
}


.st {
	font-weight: bold;  font-size:10.5;
}
.st {
	font-weight: bold;
}
.st {
	font-weight: bold;
}
.st {
	font-weight: bold;
}
.ltf {
	text-align: right;
}
.ltf {
	font-weight: bold;
}
</style>
</head>

<body>
<table width="95%" border="0" align="center" style="font-size:12; font-family:'Times New Roman', Times, serif"  >
  <tr>
    <td colspan="3" class="cent">JASIKAN ST. FRANCIS' COMPLEX SCHOOL</td>
  </tr>
  <tr>
    <td colspan="3" class="fg" ><table width="90%" border="0" align="center">
        <tr>
          <td width="45%">Tel: +233-242911808</td>
          <td width="30%" rowspan="4" align="left"><img src="../image/Jasikan Logo Logo 2.JPG" width="75" height="75" /></td>
          <td width="25%">P. O. Box 136</td>
        </tr>
        <tr>
          <td>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;+233-246504604</td>
          <td>Jasikan-Buem</td>
        </tr>
         <tr>
          <td>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;+233-243404027</td>
          <td>V/R, Ghana</td>
        </tr>
         <tr>
          <td>Email: jasikanstfrancis@yahoo.com </td>
          <td>&nbsp;</td>
        </tr>
        
    </table></td>
  </tr>
  <tr style="background-color:#006; color:#FFF">
    <td colspan="2"  >
    	Date: 
        
        <?php   
		
						$yr = substr($row['fdate'],0,4);
						$mt = substr($row['fdate'],5,2);
						$dy = substr($row['fdate'],8,2);
						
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
						
						?><br/>
        
     </td>
     <td width="62%"> Receipt No.: <?php echo $row['receiptno']; ?> </td>
  </tr>
  
  <tr>
    <td colspan="3" align="center" style="color:#006; font-size:16px; font-weight:bold; text-decoration:underline">School Material  Receipt </td>
  </tr>
  
   <tr>
    <td width="30%" height="26" class="st">Received from:</td>
    <td colspan="2" style=" font-size:13"><?php echo "<strong> ". $row['name'] . " </strong> with ID  <strong>". $row['regno']."</strong> of class <strong>". $ccl. " </strong>"; ?></td>
  </tr>
   <tr>
    <td class="st" style=" font-size:13">The sum of:</td>
    <td colspan="2"><?php echo strtoupper($row['words']). " GHANA CEDIS " .  " ONLY";?>
     </td>
  </tr>
   <tr>
    <td class="st">Being:</td>
    <td colspan="2" style=" font-size:13"><?php  
		$term = substr($row['session'],4,1);
		if($term ==1)
		{
			$tr = "FIRST TERM";
		}
		else if($term ==2)
		{
			$tr = "SECOND TERM";
		}
		else if($term ==3)
		{
			$tr = "THIRD TERM";
		}
		
		
			echo "PAYMENT OF SCHOOL MATERIALS FOR ". $tr . " ". $scc. " ACADEMIC YEAR";
		
	?></td>
  </tr>
  <tr>
    <td colspan="3" class="st">Amount in Figures:<strong style="font-family:Arial, Helvetica, sans-serif font-size:13"> <?php  echo "   GH¢ ".$row['amount']; ?> </strong></td>
  </tr>
  <tr>
    <td colspan="3"><table width="95%" border="1" cellspacing="0" cellpadding="0">
      <tr>
        <th width="41%" scope="col">Description of School Item</th>
        <th scope="col" >Qunatity</th>
      </tr>
      <?php
      	while($row_assess = mysql_fetch_array($matquery ))
		{
			
			$num = 1;
			if($num%2 ==1)
			{   
				$matereial= $row_assess['material'] . " for ". $ccl;
				
	?>
      <tr>
        <td>  <?php      echo $matereial; ?> </td>
        <td width="59%" align="center" ><strong>
          <?php  echo $row_assess['quant'] ?>
        </strong></td>
        
      </tr>
        <?php
			}
			if($num%2 ==0)
			{
				$matereial=   $row_assess['material'] . " for ". $ccl;
				
	?>
      <tr>
        <td>  <?php      echo $matereial; ?> </td>
        <td width="59%" align="center" ><strong>
          <?php  echo $row_assess['quant'] ?>
        </strong></td>
        </tr>
      
       <?php
			}
			$num++;
		}
	   ?>
    </table></td>
  </tr>
  <tr>
    <td colspan="3" class="st">
      
	
	
	  
	  </span> </td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp; </td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2" align="center"><span class="font_fot"> 
    .......................................................</span></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2" align="center"> <?php echo  strtoupper($name) ?></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2" class="cent"> Stamp: 1</td>
  </tr>
  <tr>
    <td colspan="3"  class="cent1">&nbsp;</td>
  </tr>
</table>
<?php
	
	mysql_close($schoolcon);
	?>	
</body>
</html>
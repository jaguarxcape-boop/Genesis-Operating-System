<?php
include_once("../connections/connection.php");

	//get variables
	$get_level = $_POST['level'];
	$gt_session = $_POST['session'];
	// get other fees variables
	$fees_variabls = mysql_query("SELECT oth1, oth2,oth3, oth4, oth5, oth6, oth7, oth8, oth9, oth10, oth11, oth12 
								from 	schoolacc.oth_fees_head");
	$fetch_fees = mysql_fetch_array($fees_variabls);
	
	//get level 
	$level_query = mysql_query("SELECT level from schoolinfo.level
								WHERE levelid = '$get_level'");
	$fetch_level = mysql_fetch_array($level_query);
	$row_level = $fetch_level['level'];
	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Assessment</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		 
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
                                        
                                        		
 
                                          <td width="78%" class="main_content">
                                                	
                                                    
                                              <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                               		  <tr class="me">
                                               		    <td class="ui-corner-top" colspan="3" style="padding:1%;">STUDENTS BILLING SYSTEM ( SET <?php  echo " ". strtoupper($row_level). " FEES FOR SESSION ". $gt_session . " )";  ?></td> </tr>
                                                      <tr>
                                                        <td colspan="3" style="color:#09C; font-weight:bold;">
    <?php
		if(isset($_POST['send']))
		{
			//get variabls
			$dstatus = $_POST['dstatus'];
			$level =$_POST['level'];
			$class = $_POST['class'];
			$tutuion = $_POST['tution'];
			$coputer = $_POST['computer'];
			$sports = $_POST['sports'];
			$extra =$_POST['extra'];
			$maintain = $_POST['maintain'];
			$pta = $_POST['pta'];
			$oth1 = $_POST['oth1'];
			$oth2 = $_POST['oth2'];
			$oth3 = $_POST['oth3'];
			$oth4 = $_POST['oth4'];
			$oth5 = $_POST['oth5'];
			$oth6 = $_POST['oth6'];
			$oth7 = $_POST['oth7'];
			$oth8 = $_POST['oth8'];
			$oth9 = $_POST['oth9'];
			$oth10 = $_POST['oth10'];
			$oth11 = $_POST['oth11'];
			$oth12 = $_POST['oth12'];
			
			
			$total_fees = $tutuion + $coputer + $sports + $extra + $maintain + $pta + $oth1 + $oth2 + $oth3 + $oth4 + $oth5 + $oth6
							+ $oth7 + $oth8 + $oth9 + $oth10 + $oth11 + $oth12;
							 
			$csession = $_POST['session'];
			
			$prevent_duplicate_query = mysql_query("SELECT * from schoolacc.term_fees
										WHERE session = '$csession' and levelid = '$level' and cid ='$class' and st = '$dstatus'");
			if (mysql_num_rows($prevent_duplicate_query) == 1)
			{
				// update terms_fees table
				$udate_query = mysql_query("UPDATE schoolacc.term_fees
									set sch_fees = '$tutuion', extra_classes = '$extra', comp_levy = '$coputer', sports = '$sports',
									maintain = '$maintain',pta = '$pta',oth1 = '$oth1', oth2 = '$oth2',oth3 = '$oth3', oth4 = '$oth4',
									oth5 = '$oth5', oth6 = '$oth6', oth7 = '$oth7', oth8 = '$oth8',	oth9 = '$oth9', oth10 = '$oth10',
									oth11 = '$oth11', oth12 = '$oth12'
									WHERE session = '$csession' and levelid = '$level' and cid = '$class'") or die(mysql_error());
			}
			else
			{
			//insert into terms_fees table
			$insert_query = mysql_query("insert into schoolacc.term_fees
							( levelid, st, cid, session, sch_fees, extra_classes, comp_levy, sports, maintain,pta,
							oth1, oth2,oth3, oth4, oth5, oth6, oth7, oth8, oth9, oth10, oth11, oth12)
							values('$level', '$dstatus','$class','$csession','$tutuion','$extra','$coputer','$sports','$maintain','$pta',
							'$oth1','$oth2','$oth3','$oth4','$oth5','$oth6','$oth7','$oth8','$oth9','$oth10','$oth11','$oth12')")
							or die(mysql_error());
			}
			
			echo "Total fees for " .$row_level . " is ". $total_fees ; 
		}
	?>
                                                        
                                                        </td> 
                                                </tr>
      <form name="frm" action="set_fees.php" method="post">
                                                            
        <tr>
          <td width="22%" class="gred">Class</td> <td colspan="2"><select name="class" >
        	<option value=""> --- Select Class ---</option>
            <?php
			
					$classquery= mysql_query("SELECT cid, class from schoolinfo.class
												where levelid ='$get_level' 
												order by levelid, class");
												
					while($classrow = mysql_fetch_array($classquery))
					{
			?>
            <option value="<?php  echo $classrow['cid']; ?>"> <?php  echo $classrow['class']; ?></option>
            <?php
			
					}
			?>
        </select>
        <input type="hidden" value="<?php  echo $gt_session; ?>" name="session" />
        <input type="hidden" value="<?php  echo $get_level; ?>" name="level" />
        
         &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
        Status
        &nbsp;&nbsp;&nbsp; Day  
           <input type='radio' checked="checked" value="Day" name="dstatus"/>
          &nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Boarder
           <input type='radio' value="Boarder" sex name="dstatus"/>
         &nbsp;
        </td></tr>
         
          <tr>
          <td width="22%" class="gred">Tuition Fees</td> 
          <td colspan="2">    <input type="text" name="tution" required = "required"/> 	</td>
          </tr>
          <tr>
          <td width="22%" class="gred">ICT Develpment Levy</td> 
          <td colspan="2">    <input type="text" name="computer" /> 	</td>
          </tr>
          <tr>
          <td width="22%" class="gred">Sports</td> 
          <td colspan="2">    <input type="text" name="sports" /> 	</td>
          </tr>
          <tr>
          <td width="22%" class="gred">Extra Classes</td> 
          <td colspan="2">    <input type="text" name="extra" /> 	</td>
          </tr>
          <tr>
          <td width="22%" class="gred">Maintenace Fees</td> 
          <td colspan="2">    <input type="text" name="maintain" /> 	</td>
          </tr>
          
          <td width="22%" class="gred">P. T. A. Levy</td> 
          <td colspan="2">    <input type="text" name="pta" /> 	</td>
          </tr>
   		  <?php
		  	if($fetch_fees['oth1'] !='')
			{
		  ?>
          <tr>
          <td width="22%" class="gred"><?php  echo $fetch_fees['oth1']?></td> 
          <td colspan="2">    <input type="text" name="oth1" /> 	</td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='oth1' value='0'>";
			}
			if($fetch_fees['oth2'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"><?php  echo $fetch_fees['oth2'];?></td> 
          <td colspan="2">    <input type="text" name="oth2" /> 	</td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='oth2' value='0'>";
			}

			if($fetch_fees['oth3'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"> <?php   echo $fetch_fees['oth3'];?></td> 
          <td colspan="2">    <input type="text" name="oth3" /> 	</td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='oth3' value='0'>";
			}

			if($fetch_fees['oth4'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"> <?php   echo $fetch_fees['oth4'];?></td> 
          <td colspan="2">    <input type="text" name="oth4" /> 	</td>
          </tr>
          <?php 
			}
			else
			{
				echo "<input type='hidden' name='oth4' value='0'>";
			}

			if($fetch_fees['oth5'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"> <?php   echo $fetch_fees['oth5'];?></td> 
          <td colspan="2">    <input type="text" name="oth5" /> 	</td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='oth5' value='0'>";
			}

			if($fetch_fees['oth6'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"> <?php   echo $fetch_fees['oth6'];?></td> 
          <td colspan="2">    <input type="text" name="oth6" /> 	</td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='oth6' value='0'>";
			}

			if($fetch_fees['oth7'] !='')
			{
		  ?>
           <tr>
          <td width="22% class="gred""> <?php   echo $fetch_fees['oth7'];?></td> 
          <td colspan="2">    <input type="text" name="oth7" /> 	</td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='oth7' value='0'>";
			}

			if($fetch_fees['oth8'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"> <?php   echo $fetch_fees['oth8'];?></td> 
          <td colspan="2">    <input type="text" name="oth8" /> 	</td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='oth8' value='0'>";
			}

		  if($fetch_fees['oth9'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"> <?php   echo $fetch_fees['oth9'];?></td> 
          <td colspan="2">    <input type="text" name="oth9" /> 	</td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='oth9' value='0'>";
			}

		  if($fetch_fees['oth10'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"> <?php   echo $fetch_fees['oth10'];?></td> 
          <td colspan="2">    <input type="text" name="oth10" /> 	</td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='oth10' value='0'>";
			}

		  if($fetch_fees['oth11'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"> <?php   echo $fetch_fees['oth11'];?></td> 
          <td colspan="2">    <input type="text" name="oth11" /> 	</td>
          </tr>
          <?php
			}
			else 
			{
				echo "<input type='hidden' name='oth11' value='0'>";
			}

		  if($fetch_fees['oth12'] !='')
			{
		  ?>
           <tr>
          <td width="22%" class="gred"> <?php   echo $fetch_fees['oth12'];?></td> 
          <td colspan="2">    <input type="text" name="oth12" /> 	</td>
          </tr>
          <?php
			}
			else
			{
				echo "<input type='hidden' name='oth12' value='0'>";
			}

		  ?>
                                    <tr id='bgg'>
                                                              <td></td> <td width="60%"><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td> 
                                                        <td width="18%"></td></tr>
          </form>           
                                              </table>
                                          
                                                
                                            </td>
                                           
                                        
                                        </tr>
                      </table>
                             
          </div><!--ends main content -->
                    
                   
                    <div id="footer_top"></div>
                    
        
        
        </div>
<?php
	
	mysql_close($schoolcon);
	?>				
</body>
</html>